import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAccountPresenceCredentials,
  listRegisteredAccounts,
  authenticateAccount,
  registerAccount,
  updateAccountDetails,
  updateAccountPhoto,
} from './auth.js';

test('new registrations are stored globally before being saved to this browser', async () => {
  const previousLocalStorage = globalThis.localStorage;
  const previousFetch = globalThis.fetch;
  const values = new Map();
  let requestBody;
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      account: { id: 42, name: 'Ana Silva' },
    }), { status: 201 });
  };

  try {
    const account = await registerAccount({
      name: 'Ana Silva',
      ra: '123',
      email: 'ANA@example.com',
      password: 'strong-password',
    }, 'https://api.example.com');

    assert.equal(account.id, '42');
    assert.equal(account.email, 'ana@example.com');
    assert.equal(requestBody.password, undefined);
    assert.equal(requestBody.passwordHash.length, 64);
    assert.equal(listRegisteredAccounts()[0].id, '42');
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
    globalThis.fetch = previousFetch;
  }
});

test('failed global registration does not create a browser-only account', async () => {
  const previousLocalStorage = globalThis.localStorage;
  const previousFetch = globalThis.fetch;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.fetch = async () => new Response(
    JSON.stringify({ erro: 'Não foi possível conectar ao servidor de contas.' }),
    { status: 503 },
  );

  try {
    await assert.rejects(registerAccount({
      name: 'Ana Silva',
      ra: '123',
      email: 'ana@example.com',
      password: 'strong-password',
    }, 'https://api.example.com'), /Não foi possível conectar ao servidor de contas/);
    assert.equal(values.has('juntai:accounts'), false);
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
    globalThis.fetch = previousFetch;
  }
});

test('global account login synchronizes credentials on a new device', async () => {
  const previousLocalStorage = globalThis.localStorage;
  const previousFetch = globalThis.fetch;
  const values = new Map();
  const expectApiUrl = 'https://api.example.com/api/users/authenticate';
  let requestUrl = '';
  let requestBody;
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      account: {
        id: '42',
        name: 'Ana Silva',
        email: 'ana@example.com',
        salt: 'c'.repeat(32),
        passwordHash: 'd'.repeat(64),
      },
    }), { status: 200 });
  };

  try {
    const user = await authenticateAccount('ana@example.com', 'strong-password', 'https://api.example.com');

    assert.equal(requestUrl, expectApiUrl);
    assert.deepEqual(requestBody, {
      email: 'ana@example.com',
      password: 'strong-password',
    });
    assert.equal(user.id, '42');
    assert.equal(user.email, 'ana@example.com');
    assert.equal(listRegisteredAccounts()[0].id, '42');
    assert.equal(getAccountPresenceCredentials(user.email).salt, 'c'.repeat(32));
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
    globalThis.fetch = previousFetch;
  }
});

test('global login replaces a device-local verifier with the account verifier', async () => {
  const previousLocalStorage = globalThis.localStorage;
  const previousFetch = globalThis.fetch;
  const existingAccount = {
    id: 'legacy-id',
    name: 'Ana Silva',
    ra: '123',
    email: 'ana@example.com',
    salt: 'a'.repeat(32),
    passwordHash: 'b'.repeat(64),
  };
  const values = new Map([['juntai:accounts', JSON.stringify([existingAccount])]]);
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };
  globalThis.fetch = async () => new Response(JSON.stringify({
    account: {
      id: '42',
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'c'.repeat(32),
      passwordHash: 'd'.repeat(64),
    },
  }), { status: 200 });

  try {
    const user = await authenticateAccount('ana@example.com', 'strong-password', 'https://api.example.com');

    assert.equal(user.id, '42');
    assert.equal(user.ra, '123');
    assert.equal(getAccountPresenceCredentials(user.email).salt, 'c'.repeat(32));
    assert.equal(listRegisteredAccounts()[0].id, '42');
    assert.deepEqual(listRegisteredAccounts()[0].legacyIds, ['legacy-id']);
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
    globalThis.fetch = previousFetch;
  }
});

test('profile photos persist with account details and can be removed', () => {
  const previousLocalStorage = globalThis.localStorage;
  const accounts = [{
    id: 'account-1',
    name: 'Ana Silva',
    ra: '123',
    email: 'ana@example.com',
    salt: 'salt',
    passwordHash: 'hash',
  }];
  const values = new Map([['juntai:accounts', JSON.stringify(accounts)]]);
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    const photo = 'data:image/jpeg;base64,ZmFrZQ==';
    updateAccountPhoto('account-1', photo);
    assert.equal(listRegisteredAccounts()[0].profilePhoto, photo);

    updateAccountDetails('ana@example.com', {
      name: 'Ana Silva',
      ra: '123',
      email: 'ana@example.com',
    });

    assert.equal(listRegisteredAccounts()[0].profilePhoto, photo);

    updateAccountPhoto('account-1', null);
    assert.equal(listRegisteredAccounts()[0].profilePhoto, null);
    assert.throws(
      () => updateAccountPhoto('account-1', 'data:image/png;base64,ZmFrZQ=='),
      (error) => error instanceof Error,
    );
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
  }
});

test('presence credentials are derived from the matching local account', () => {
  const previousLocalStorage = globalThis.localStorage;
  const accounts = [{
    id: '42',
    name: 'Ana Silva',
    ra: '123',
    email: 'ana@example.com',
    salt: 'a'.repeat(32),
    passwordHash: 'b'.repeat(64),
  }];
  const values = new Map([['juntai:accounts', JSON.stringify(accounts)]]);
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    assert.deepEqual(getAccountPresenceCredentials('ANA@example.com'), {
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
      passwordVerifier: `pbkdf2$120000$sha256$${'a'.repeat(32)}$${'b'.repeat(64)}`,
    });
    assert.throws(
      () => getAccountPresenceCredentials('missing@example.com'),
      /Não foi possível identificar sua conta/,
    );
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
  }
});
