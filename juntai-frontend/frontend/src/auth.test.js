import assert from 'node:assert/strict';
import test from 'node:test';
import {
  listRegisteredAccounts,
  updateAccountDetails,
  updateAccountPhoto,
} from './auth.js';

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
