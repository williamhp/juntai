export function canViewPost({
  post,
  authorId,
  currentAccountId,
  friendIds,
  currentCommunityIds,
  authorCommunityIds,
}) {
  if (authorId === currentAccountId) return true;
  if (post.sourceType === 'friend') return friendIds.has(authorId);
  return post.sourceType === 'community'
    && typeof post.communityId === 'string'
    && currentCommunityIds.has(post.communityId)
    && authorCommunityIds.has(post.communityId);
}
