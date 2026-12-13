import assert from 'node:assert/strict';
import test from 'node:test';
import { canViewPost } from './feedVisibility.js';

const currentAccountId = 'account-current';
const friendIds = new Set(['account-friend']);
const currentCommunityIds = new Set(['community-shared']);

test('feed visibility allows accepted friends and shared community posts only', () => {
  const visibility = (post, authorId, authorCommunityIds = new Set()) => canViewPost({
    post,
    authorId,
    currentAccountId,
    friendIds,
    currentCommunityIds,
    authorCommunityIds,
  });

  assert.equal(visibility({ sourceType: 'friend' }, 'account-friend'), true);
  assert.equal(visibility({ sourceType: 'friend' }, 'account-stranger'), false);
  assert.equal(visibility({ sourceType: 'community' }, currentAccountId), true);
  assert.equal(visibility({
    sourceType: 'community',
    communityId: 'community-shared',
  }, 'account-member', new Set(['community-shared'])), true);
  assert.equal(visibility({
    sourceType: 'community',
    communityId: 'community-shared',
  }, 'account-outsider'), false);
});
