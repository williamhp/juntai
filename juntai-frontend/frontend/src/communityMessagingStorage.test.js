import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteCommunityMessage,
  readCommunityMessages,
  sendCommunityMessage,
} from './communityMessagingStorage.js';

test('community messages and deletions stay private to their sender account', () => {
  const previousLocalStorage = globalThis.localStorage;
  const previousWindow = globalThis.window;
  const previousEvent = globalThis.Event;
  const storedValues = new Map();
  globalThis.localStorage = {
    getItem: (key) => storedValues.has(key) ? storedValues.get(key) : null,
    setItem: (key, value) => storedValues.set(key, value),
  };
  globalThis.Event = class {
    constructor(type) {
      this.type = type;
    }
  };
  globalThis.window = {
    dispatchEvent() {},
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const ownMessage = sendCommunityMessage('react', 'account-a', 'Ana', '  Olá, pessoal!  ');
    const otherMessage = sendCommunityMessage('react', 'account-b', 'Bia', 'Oi!');
    sendCommunityMessage('livros', 'account-b', 'Bia', 'Clube hoje?');

    assert.deepEqual(readCommunityMessages('react', 'account-a').map((message) => message.id), [ownMessage.id]);
    assert.deepEqual(readCommunityMessages('react', 'account-b').map((message) => message.id), [otherMessage.id]);
    assert.equal(readCommunityMessages('react', 'account-a')[0].text, 'Olá, pessoal!');
    assert.equal(readCommunityMessages('livros', 'account-b').length, 1);
    assert.throws(
      () => deleteCommunityMessage('react', otherMessage.id, 'account-a'),
      (error) => error instanceof Error && error.message.includes('não foi encontrada'),
    );

    deleteCommunityMessage('react', ownMessage.id, 'account-a');
    assert.deepEqual(readCommunityMessages('react', 'account-a'), []);
    assert.deepEqual(readCommunityMessages('react', 'account-b').map((message) => message.id), [otherMessage.id]);
  } finally {
    if (previousLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previousLocalStorage;
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousEvent === undefined) delete globalThis.Event;
    else globalThis.Event = previousEvent;
  }
});
