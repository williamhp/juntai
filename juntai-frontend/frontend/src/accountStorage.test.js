import assert from 'node:assert/strict';
import test from 'node:test';
import { getAccountStorageKey, readAccountStorage, writeAccountStorage } from './accountStorage.js';

test('scoped storage does not expose a first account legacy value to new accounts', () => {
  const previousLocalStorage = globalThis.localStorage;
  const values = new Map([
    ['juntai:accounts', JSON.stringify([{ id: 'account-a' }, { id: 'account-b' }])],
    ['juntai:private-data', 'legacy data'],
  ]);
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    assert.equal(readAccountStorage('juntai:private-data', 'account-a'), 'legacy data');
    assert.equal(readAccountStorage('juntai:private-data', 'account-b'), null);

    writeAccountStorage('juntai:private-data', 'account b data', 'account-b');
    assert.equal(values.get(getAccountStorageKey('juntai:private-data', 'account-b')), 'account b data');
    assert.equal(readAccountStorage('juntai:private-data', 'account-a'), 'legacy data');
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
  }
});
