const apiBaseUrl = (import.meta.env?.VITE_API_BASE_URL || '')
  .replace(/\/+$/, '');

async function requestJson(path, options, baseUrl = apiBaseUrl) {
  const resolvedBaseUrl = baseUrl.replace(/\/+$/, '');
  if (!resolvedBaseUrl) {
    throw new Error('Configure VITE_API_BASE_URL com o endereço do backend para usar contas globais.');
  }

  let response;
  try {
    response = await fetch(`${resolvedBaseUrl}${path}`, options);
  } catch {
    throw new Error('Não foi possível conectar ao servidor de contas.');
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('O servidor de contas retornou uma resposta inválida.');
  }

  if (!response.ok) {
    const error = new Error(result.erro || 'Não foi possível concluir a operação de conta.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function registerGlobalAccount({ name, email, salt, passwordHash }, baseUrl) {
  const result = await requestJson('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, salt, passwordHash }),
  }, baseUrl);

  if (!result.account || (typeof result.account.id !== 'string' && typeof result.account.id !== 'number')) {
    throw new Error('O servidor não retornou o identificador da conta.');
  }

  return {
    id: String(result.account.id),
    name: result.account.name,
  };
}

export async function getGlobalSuggestedAccounts(excludeAccount, baseUrl) {
  const exclusionParameter = typeof excludeAccount === 'string'
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(excludeAccount)
    ? `excludeEmail=${encodeURIComponent(excludeAccount)}`
    : typeof excludeAccount === 'string' && /^\d+$/.test(excludeAccount)
      && Number.isSafeInteger(Number(excludeAccount))
      && Number(excludeAccount) >= 1
      && Number(excludeAccount) <= 2147483647
      ? `excludeId=${encodeURIComponent(excludeAccount)}`
      : '';
  const query = exclusionParameter ? `?${exclusionParameter}` : '';
  const result = await requestJson(`/api/users/suggestions${query}`, undefined, baseUrl);

  if (!Array.isArray(result.accounts) || result.accounts.some((account) => (
    !account
    || (typeof account.id !== 'string' && typeof account.id !== 'number')
    || typeof account.name !== 'string'
    || (account.online !== undefined && typeof account.online !== 'boolean')
  ))) {
    throw new Error('A lista global de usuários retornada pelo servidor é inválida.');
  }

  return result.accounts.map((account) => ({
    id: String(account.id),
    name: account.name,
    online: account.online === true,
  }));
}

export async function updateGlobalUserPresence(credentials, baseUrl) {
  const updatePresence = () => requestJson('/api/users/presence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: credentials.email,
      passwordVerifier: credentials.passwordVerifier,
    }),
  }, baseUrl);

  try {
    return await updatePresence();
  } catch (error) {
    if (error.status !== 401) throw error;

    await registerGlobalAccount({
      name: credentials.name,
      email: credentials.email,
      salt: credentials.salt,
      passwordHash: credentials.passwordHash,
    }, baseUrl);
    return updatePresence();
  }
}
