import assert from 'node:assert/strict';
import test from 'node:test';
import { getGlobalSuggestedAccounts, registerGlobalAccount } from './accountApi.js';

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

test('global suggestions return only account ids and names', async () => {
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
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva' }]);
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
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva' }]);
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
