import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getGlobalSuggestedAccounts,
  registerGlobalAccount,
  updateGlobalUserPresence,
} from './accountApi.js';

test('global registration sends the password verifier over the API and normalizes its id', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ account: { id: 42, name: 'Ana Silva' } }), { status: 201 });
  };

  try {
    const account = await registerGlobalAccount({
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
    }, 'https://api.example.com/');

    assert.equal(requestUrl, 'https://api.example.com/api/users');
    assert.equal(requestBody.email, 'ana@example.com');
    assert.equal(requestBody.passwordHash, 'b'.repeat(64));
    assert.deepEqual(account, { id: '42', name: 'Ana Silva' });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions normalize account ids and offline state', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accounts: [{ id: 42, name: 'Ana Silva' }],
    }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('7', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions?excludeId=7');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: false }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions omit legacy non-numeric account ids', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({ accounts: [{ id: 42, name: 'Ana Silva' }] }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('account-legacy-123', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: false }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions exclude legacy accounts by email and include online state', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accounts: [{ id: 42, name: 'Ana Silva', online: true }],
    }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('ana@example.com', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions?excludeEmail=ana%40example.com');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: true }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('presence heartbeat sends the signed-in account verifier', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ status: 'online' }), { status: 200 });
  };

  try {
    await updateGlobalUserPresence({
      email: 'ana@example.com',
      passwordVerifier: `pbkdf2$120000$sha256$${'a'.repeat(32)}$${'b'.repeat(64)}`,
    }, 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/presence');
    assert.equal(requestBody.email, 'ana@example.com');
    assert.match(requestBody.passwordVerifier, /^pbkdf2\$/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('presence heartbeat registers a local-only account without sending its password', async () => {
  const previousFetch = globalThis.fetch;
  const requestUrls = [];
  let registrationBody;
  globalThis.fetch = async (url, options) => {
    requestUrls.push(url);
    const body = JSON.parse(options.body);
    if (url.endsWith('/api/users/presence') && requestUrls.filter((item) => item.endsWith('/api/users/presence')).length === 1) {
      return new Response(JSON.stringify({ erro: 'Conta não encontrada.' }), { status: 401 });
    }
    if (url.endsWith('/api/users')) {
      registrationBody = body;
      return new Response(JSON.stringify({ account: { id: 43, name: body.name } }), { status: 201 });
    }
    return new Response(JSON.stringify({ status: 'online' }), { status: 200 });
  };

  try {
    await updateGlobalUserPresence({
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
      passwordVerifier: `pbkdf2$120000$sha256$${'a'.repeat(32)}$${'b'.repeat(64)}`,
    }, 'https://api.example.com');

    assert.deepEqual(requestUrls, [
      'https://api.example.com/api/users/presence',
      'https://api.example.com/api/users',
      'https://api.example.com/api/users/presence',
    ]);
    assert.equal(registrationBody.password, undefined);
    assert.equal(registrationBody.passwordHash, 'b'.repeat(64));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global registration reports API validation errors', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ erro: 'Já existe uma conta cadastrada com este e-mail.' }),
    { status: 409 },
  );

  try {
    await assert.rejects(
      registerGlobalAccount({
        name: 'Ana Silva',
        email: 'ana@example.com',
        salt: 'a'.repeat(32),
        passwordHash: 'b'.repeat(64),
      }, 'https://api.example.com'),
      /Já existe uma conta cadastrada com este e-mail/,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});
