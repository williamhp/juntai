import assert from 'node:assert/strict';
import test from 'node:test';
import { getMessagingContactIds } from './messagingStorage.js';

test('message contacts only include friends and participants in the current account threads', () => {
  const contacts = getMessagingContactIds(
    [
      { participants: ['new-account', 'friend-account'] },
      { participants: ['old-account', 'another-old-account'] },
    ],
    [
      { members: ['new-account', 'accepted-friend'] },
      { members: ['old-account', 'another-old-account'] },
    ],
    'new-account',
  );

  assert.deepEqual([...contacts].sort(), ['accepted-friend', 'friend-account']);
});
