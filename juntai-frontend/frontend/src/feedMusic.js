export const feedMusicPlayerToggleEvent = 'juntai:feed-music-player-toggle';

export function getFeedMusicTracks(posts, libraryTracks = []) {
  const publishedTracks = posts.flatMap((post) => (post.attachments || [])
    .filter((attachment) => attachment.type === 'music')
    .map((attachment) => ({
      id: `post:${post.id}:${attachment.id}`,
      mediaId: attachment.id,
      source: 'post',
      ownerId: post.ownerId,
      ...(attachment.remote === true ? { postId: post.id, remote: true } : {}),
      title: attachment.name,
      artist: post.author,
    })));

  return [...libraryTracks, ...publishedTracks];
}

export function getAdjacentMusicTrack(tracks, currentTrackId, direction) {
  if (!tracks.length) return null;
  const currentIndex = tracks.findIndex((track) => track.id === currentTrackId);
  const baseIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextIndex = (baseIndex + direction + tracks.length) % tracks.length;
  return tracks[nextIndex];
}
