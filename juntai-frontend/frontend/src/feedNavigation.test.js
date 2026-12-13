import assert from 'node:assert/strict';
import test from 'node:test';
import { feedSections, isFeedSection, matchesFeedSection } from './feedNavigation.js';

test('feed menu categories filter photos, friends, all publications, and reactions', () => {
  const photoPost = {
    id: 'photo-post',
    sourceType: 'friend',
    likes: 0,
    comments: 0,
    attachments: [{ type: 'photo' }],
  };
  const reactedPost = {
    id: 'reacted-post',
    sourceType: 'community',
    likes: 0,
    comments: 0,
    attachments: [],
  };

  assert.equal(feedSections.length, 4);
  assert.equal(isFeedSection('photos'), true);
  assert.equal(isFeedSection('unknown'), false);
  assert.equal(matchesFeedSection(photoPost, 'photos'), true);
  assert.equal(matchesFeedSection(photoPost, 'friends'), true);
  assert.equal(matchesFeedSection(photoPost, 'publications'), true);
  assert.equal(matchesFeedSection(reactedPost, 'reactions', new Set(['reacted-post'])), true);
  assert.equal(matchesFeedSection(reactedPost, 'reactions'), false);
});
