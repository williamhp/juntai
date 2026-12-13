const accountsStorageKey = 'juntai:accounts';
const legacyDataOwnerStorageKey = 'juntai:legacy-data-owner';

export function getCurrentAccountId() {
  const storedUser = localStorage.getItem('user');
  if (storedUser === null) return null;

  let user;
  try {
    user = JSON.parse(storedUser);
  } catch {
    throw new Error('Os dados da sessão estão inválidos. Saia e entre novamente.');
  }

  if (typeof user?.id === 'string' && user.id) return user.id;
  if (typeof user?.email === 'string' && user.email.trim()) return user.email.trim().toLowerCase();
  throw new Error('Não foi possível identificar a conta atual.');
}

function resolveAccountId(accountId) {
  const resolvedId = typeof accountId === 'string' && accountId.trim()
    ? accountId.trim()
    : getCurrentAccountId();
  if (!resolvedId) throw new Error('Entre na sua conta para acessar os dados salvos.');
  return resolvedId;
}

function isLegacyDataOwner(accountId) {
  const storedOwnerId = localStorage.getItem(legacyDataOwnerStorageKey);
  if (storedOwnerId !== null) return storedOwnerId === accountId;

  const storedAccounts = localStorage.getItem(accountsStorageKey);
  if (storedAccounts === null) return false;

  let accounts;
  try {
    accounts = JSON.parse(storedAccounts);
  } catch {
    throw new Error('Não foi possível verificar a conta proprietária dos dados antigos.');
  }
  if (!Array.isArray(accounts)) {
    throw new Error('A lista de contas salvas está inválida.');
  }

  const firstAccount = accounts[0];
  if (!firstAccount) return false;
  const firstAccountId = typeof firstAccount.id === 'string' && firstAccount.id
    ? firstAccount.id
    : typeof firstAccount.email === 'string'
      ? firstAccount.email.trim().toLowerCase()
      : '';
  if (!firstAccountId) return false;
  localStorage.setItem(legacyDataOwnerStorageKey, firstAccountId);
  return firstAccountId === accountId;
}

export function getAccountStorageKey(baseKey, accountId) {
  const resolvedId = resolveAccountId(accountId);
  return `${baseKey}:account:${encodeURIComponent(resolvedId.toLowerCase())}`;
}

export function readAccountStorage(baseKey, accountId) {
  const resolvedId = resolveAccountId(accountId);
  const scopedKey = getAccountStorageKey(baseKey, resolvedId);
  const scopedValue = localStorage.getItem(scopedKey);
  if (scopedValue !== null) return scopedValue;

  return isLegacyDataOwner(resolvedId) ? localStorage.getItem(baseKey) : null;
}

export function writeAccountStorage(baseKey, value, accountId) {
  localStorage.setItem(getAccountStorageKey(baseKey, accountId), value);
}

export function getAccountDatabaseName(baseName, accountId) {
  const resolvedId = resolveAccountId(accountId);
  return isLegacyDataOwner(resolvedId)
    ? baseName
    : `${baseName}:${encodeURIComponent(resolvedId.toLowerCase())}`;
}
