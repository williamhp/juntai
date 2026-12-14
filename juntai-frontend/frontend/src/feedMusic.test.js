import assert from 'node:assert/strict';
import test from 'node:test';
import { getAdjacentMusicTrack, getFeedMusicTracks } from './feedMusic.js';

test('feed music queue combines library tracks with published audio', () => {
  const queue = getFeedMusicTracks([{
    id: 'post-1',
    ownerId: 'account-1',
    author: 'Ana',
    attachments: [
      { id: 'audio-1', type: 'music', name: 'Faixa.mp3' },
      { id: 'photo-1', type: 'photo', name: 'Foto.png' },
    ],
  }], [{ id: 'library-song', source: 'library', title: 'Biblioteca' }]);

  assert.equal(queue.length, 2);
  assert.equal(queue[0].id, 'library-song');
  assert.deepEqual(queue[1], {
    id: 'post:post-1:audio-1',
    mediaId: 'audio-1',
    source: 'post',
    ownerId: 'account-1',
    title: 'Faixa.mp3',
    artist: 'Ana',
  });
});

test('music queue changes tracks in either direction and wraps around', () => {
  const tracks = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];

  assert.equal(getAdjacentMusicTrack(tracks, 'one', -1).id, 'three');
  assert.equal(getAdjacentMusicTrack(tracks, 'three', 1).id, 'one');
  assert.equal(getAdjacentMusicTrack([], 'missing', 1), null);
});

test('music queue keeps the remote post identity for authenticated playback', () => {
  const [track] = getFeedMusicTracks([{
    id: 'post-a',
    ownerId: '42',
    author: 'Ana',
    attachments: [{
      id: 'audio-a',
      type: 'music',
      name: 'Faixa.mp3',
      remote: true,
    }],
  }]);

  assert.equal(track.postId, 'post-a');
  assert.equal(track.remote, true);
});
