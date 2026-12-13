export const feedMenuNavigationEvent = 'juntai:feed-menu-navigation';

export const feedSections = [
  { id: 'photos', label: 'Fotos' },
  { id: 'friends', label: 'Amigos' },
  { id: 'publications', label: 'Publicações' },
  { id: 'reactions', label: 'Reações' },
];

export function isFeedSection(section) {
  return feedSections.some((item) => item.id === section);
}

export function matchesFeedSection(post, section, likedPostIds = new Set()) {
  if (section === 'photos') {
    return post.attachments?.some((attachment) => attachment.type === 'photo') || false;
  }
  if (section === 'friends') return post.sourceType === 'friend';
  if (section === 'reactions') {
    return post.likes > 0 || post.comments > 0 || likedPostIds.has(post.id);
  }
  return section === 'publications';
}
