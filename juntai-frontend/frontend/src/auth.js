import { authenticateGlobalAccount, registerGlobalAccount } from './accountApi.js';

const accountsStorageKey = 'juntai:accounts';
const legacyDataOwnerStorageKey = 'juntai:legacy-data-owner';
const passwordIterations = 120_000;
const maximumProfilePhotoLength = 1_000_000;

function createAccountId() {
  return globalThis.crypto?.randomUUID?.() || `account-${Date.now()}-${Math.random()}`;
}

function readAccounts() {
  const storedAccounts = localStorage.getItem(accountsStorageKey);
  if (storedAccounts === null) return [];

  let accounts;
  try {
    accounts = JSON.parse(storedAccounts);
  } catch {
    throw new Error('Não foi possível ler as contas salvas neste navegador.');
  }

  if (!Array.isArray(accounts) || accounts.some((account) => (
    !account
    || typeof account.name !== 'string'
    || typeof account.ra !== 'string'
    || typeof account.email !== 'string'
    || typeof account.salt !== 'string'
    || typeof account.passwordHash !== 'string'
    || (account.legacyIds !== undefined
      && (!Array.isArray(account.legacyIds)
        || account.legacyIds.some((legacyId) => typeof legacyId !== 'string' || !legacyId)))
    || (account.profilePhoto !== undefined
      && account.profilePhoto !== null
      && (typeof account.profilePhoto !== 'string'
        || !account.profilePhoto.startsWith('data:image/jpeg;base64,')
        || account.profilePhoto.length > maximumProfilePhotoLength))
  ))) {
    throw new Error('Os dados das contas salvas estão inválidos.');
  }

  const accountsWithIds = accounts.map((account) => (
    typeof account.id === 'string' && account.id
      ? account
      : { ...account, id: createAccountId() }
  ));
  if (accountsWithIds.some((account, index) => account !== accounts[index])) {
    localStorage.setItem(accountsStorageKey, JSON.stringify(accountsWithIds));
  }
  return accountsWithIds;
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Este navegador não oferece suporte ao cadastro seguro.');
  }

  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const hash = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode(salt),
      iterations: passwordIterations,
      hash: 'SHA-256',
    },
    key,
    256,
  );

  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function registerAccount({ name, ra, email, password }, apiBaseUrl) {
  const normalizedName = name.trim();
  const normalizedRa = ra.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedName || !normalizedRa || !normalizedEmail || password.length < 8) {
    throw new Error('Preencha todos os campos e use uma senha com pelo menos 8 caracteres.');
  }
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Este navegador não oferece suporte ao cadastro seguro.');
  }

  const accounts = readAccounts();
  if (accounts.some((account) => account.email.toLowerCase() === normalizedEmail)) {
    throw new Error('Já existe uma conta cadastrada com este e-mail.');
  }
  if (accounts.some((account) => account.ra.toLowerCase() === normalizedRa.toLowerCase())) {
    throw new Error('Já existe uma conta cadastrada com este número de RA.');
  }

  const randomSalt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(randomSalt, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const passwordHash = await hashPassword(password, salt);
  const globalAccount = await registerGlobalAccount({
    name: normalizedName,
    email: normalizedEmail,
    salt,
    passwordHash,
  }, apiBaseUrl);
  const account = {
    id: globalAccount.id,
    name: normalizedName,
    ra: normalizedRa,
    email: normalizedEmail,
    salt,
    passwordHash,
  };

  if (localStorage.getItem(legacyDataOwnerStorageKey) === null) {
    const firstAccount = accounts[0] || account;
    localStorage.setItem(
      legacyDataOwnerStorageKey,
      firstAccount.id || firstAccount.email.toLowerCase(),
    );
  }
  localStorage.setItem(accountsStorageKey, JSON.stringify([...accounts, account]));
  return { id: account.id, name: account.name, ra: account.ra, email: account.email };
}

export async function authenticateAccount(identifier, password, apiBaseUrl) {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const accounts = readAccounts();
  const account = accounts.find((candidate) => (
    candidate.email.toLowerCase() === normalizedIdentifier
    || candidate.ra.toLowerCase() === normalizedIdentifier
  ));

  if (!password) return null;

  const localPasswordMatches = account
    ? await hashPassword(password, account.salt) === account.passwordHash
    : false;
  const email = account?.email || normalizedIdentifier;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return localPasswordMatches ? {
      id: account.id,
      name: account.name,
      ra: account.ra,
      email: account.email,
      profilePhoto: account.profilePhoto || null,
    } : null;
  }

  let globalAccount;
  try {
    globalAccount = await authenticateGlobalAccount(email, password, apiBaseUrl);
  } catch (authenticationError) {
    if (authenticationError.status === 401) {
      if (!account || !localPasswordMatches) return null;
      try {
        const registeredAccount = await registerGlobalAccount({
          name: account.name,
          email: account.email,
          salt: account.salt,
          passwordHash: account.passwordHash,
        }, apiBaseUrl);
        globalAccount = {
          ...registeredAccount,
          email: account.email,
          salt: account.salt,
          passwordHash: account.passwordHash,
        };
      } catch (registrationError) {
        if (registrationError.status === 409) return null;
        throw registrationError;
      }
    } else if (localPasswordMatches) {
      return {
        id: account.id,
        name: account.name,
        ra: account.ra,
        email: account.email,
        profilePhoto: account.profilePhoto || null,
      };
    } else {
      throw authenticationError;
    }
  }

  const latestAccounts = readAccounts();
  const existingAccount = latestAccounts.find((candidate) => (
    candidate.email.toLowerCase() === globalAccount.email.toLowerCase()
  ));
  const synchronizedAccount = {
    ...(existingAccount || {}),
    id: globalAccount.id,
    name: globalAccount.name,
    ra: existingAccount?.ra || '',
    email: globalAccount.email,
    salt: globalAccount.salt,
    passwordHash: globalAccount.passwordHash,
    legacyIds: [...new Set([
      ...(existingAccount?.legacyIds || []),
      ...(existingAccount?.id && existingAccount.id !== globalAccount.id ? [existingAccount.id] : []),
    ])],
    profilePhoto: existingAccount?.profilePhoto || null,
  };
  const updatedAccounts = existingAccount
    ? latestAccounts.map((candidate) => (
      candidate === existingAccount ? synchronizedAccount : candidate
    ))
    : [...latestAccounts, synchronizedAccount];

  if (localStorage.getItem(legacyDataOwnerStorageKey) === null) {
    const firstAccount = latestAccounts[0] || synchronizedAccount;
    localStorage.setItem(
      legacyDataOwnerStorageKey,
      firstAccount.id || firstAccount.email.toLowerCase(),
    );
  }
  localStorage.setItem(accountsStorageKey, JSON.stringify(updatedAccounts));

  return {
    id: synchronizedAccount.id,
    name: synchronizedAccount.name,
    ra: synchronizedAccount.ra,
    email: synchronizedAccount.email,
    profilePhoto: synchronizedAccount.profilePhoto,
  };
}

export function listRegisteredAccounts() {
  return readAccounts().map(({ id, name, ra, email, profilePhoto, legacyIds }) => ({
    id,
    name,
    ra,
    email,
    profilePhoto: profilePhoto || null,
    legacyIds: legacyIds || [],
  }));
}

export function getAccountPresenceCredentials(email) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const account = readAccounts().find((candidate) => (
    candidate.email.toLowerCase() === normalizedEmail
  ));
  if (!account) {
    throw new Error('Não foi possível identificar sua conta para atualizar a presença.');
  }

  return {
    name: account.name,
    email: account.email,
    salt: account.salt,
    passwordHash: account.passwordHash,
    passwordVerifier: `pbkdf2$${passwordIterations}$sha256$${account.salt}$${account.passwordHash}`,
  };
}

export function updateAccountDetails(currentEmail, { name, ra, email }) {
  const normalizedCurrentEmail = typeof currentEmail === 'string' ? currentEmail.trim().toLowerCase() : '';
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedRa = typeof ra === 'string' ? ra.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedCurrentEmail || !normalizedName || !normalizedRa || !normalizedEmail) {
    throw new Error('Preencha nome, e-mail e número de RA.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Informe um endereço de e-mail válido.');
  }

  const accounts = readAccounts();
  const currentAccount = accounts.find((account) => account.email.toLowerCase() === normalizedCurrentEmail);
  if (!currentAccount) throw new Error('A conta atual não foi encontrada.');

  const hasDuplicate = accounts.some((account) => (
    account !== currentAccount
    && (account.email.toLowerCase() === normalizedEmail
      || account.ra.toLowerCase() === normalizedRa.toLowerCase())
  ));
  if (hasDuplicate) throw new Error('Este e-mail ou número de RA já está sendo usado por outra conta.');

  const updatedAccount = { ...currentAccount, name: normalizedName, ra: normalizedRa, email: normalizedEmail };
  const updatedAccounts = accounts.map((account) => (
    account === currentAccount ? updatedAccount : account
  ));
  localStorage.setItem(accountsStorageKey, JSON.stringify(updatedAccounts));

  return {
    id: updatedAccount.id,
    name: updatedAccount.name,
    ra: updatedAccount.ra,
    email: updatedAccount.email,
    profilePhoto: updatedAccount.profilePhoto || null,
  };
}

export function updateAccountPhoto(accountId, profilePhoto) {
  const identifier = typeof accountId === 'string' ? accountId.trim() : '';
  if (!identifier) throw new Error('Não foi possível identificar a conta atual.');
  if (profilePhoto !== null && (
    typeof profilePhoto !== 'string'
    || !profilePhoto.startsWith('data:image/jpeg;base64,')
    || profilePhoto.length > maximumProfilePhotoLength
  )) {
    throw new Error('A foto deve ser JPEG e ter no máximo 1 MB após a otimização.');
  }

  const accounts = readAccounts();
  const currentAccount = accounts.find((account) => (
    account.id === identifier || account.email.toLowerCase() === identifier.toLowerCase()
  ));
  if (!currentAccount) throw new Error('A conta atual não foi encontrada.');

  const updatedAccount = { ...currentAccount, profilePhoto };
  const updatedAccounts = accounts.map((account) => (
    account === currentAccount ? updatedAccount : account
  ));
  try {
    localStorage.setItem(accountsStorageKey, JSON.stringify(updatedAccounts));
  } catch {
    throw new Error('Não foi possível salvar a foto neste navegador. Escolha uma imagem menor.');
  }

  return {
    id: updatedAccount.id,
    name: updatedAccount.name,
    ra: updatedAccount.ra,
    email: updatedAccount.email,
    profilePhoto: updatedAccount.profilePhoto,
  };
}

export function deleteAccount(email) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!normalizedEmail) throw new Error('Não foi possível identificar a conta atual.');

  const accounts = readAccounts();
  const remainingAccounts = accounts.filter((account) => account.email.toLowerCase() !== normalizedEmail);
  if (remainingAccounts.length === accounts.length) {
    throw new Error('A conta atual não foi encontrada no armazenamento deste navegador.');
  }

  if (localStorage.getItem(legacyDataOwnerStorageKey) === null && accounts[0]) {
    localStorage.setItem(
      legacyDataOwnerStorageKey,
      accounts[0].id || accounts[0].email.toLowerCase(),
    );
  }
  localStorage.setItem(accountsStorageKey, JSON.stringify(remainingAccounts));
}
