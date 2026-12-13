const friendshipsStorageKey = 'juntai:friendships';
const friendshipsChangedEvent = 'juntai:friendships-changed';

function isFriendship(value) {
  return value
    && Array.isArray(value.members)
    && value.members.length === 2
    && value.members.every((accountId) => typeof accountId === 'string' && accountId)
    && value.members[0] !== value.members[1]
    && typeof value.createdAt === 'string';
}

function isFriendRequest(value) {
  return value
    && typeof value.id === 'string'
    && typeof value.fromId === 'string'
    && typeof value.toId === 'string'
    && value.fromId !== value.toId
    && ['pending', 'accepted', 'declined'].includes(value.status)
    && typeof value.createdAt === 'string'
    && typeof value.updatedAt === 'string';
}

function writeFriendState(state) {
  localStorage.setItem(friendshipsStorageKey, JSON.stringify(state));
  window.dispatchEvent(new Event(friendshipsChangedEvent));
}

export function readFriendState() {
  const storedState = localStorage.getItem(friendshipsStorageKey);
  if (storedState === null) return { friendships: [], requests: [] };

  let state;
  try {
    state = JSON.parse(storedState);
  } catch {
    throw new Error('Não foi possível ler as solicitações de amizade.');
  }
  if (!state
    || !Array.isArray(state.friendships)
    || state.friendships.some((friendship) => !isFriendship(friendship))
    || !Array.isArray(state.requests)
    || state.requests.some((request) => !isFriendRequest(request))) {
    throw new Error('Os dados de amizades salvos estão inválidos.');
  }
  return state;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `friend-request-${Date.now()}-${Math.random()}`;
}

export function sendFriendRequest(fromId, toId) {
  if (!fromId || !toId || fromId === toId) {
    throw new Error('Não foi possível enviar a solicitação para esta conta.');
  }

  const state = readFriendState();
  const pair = [fromId, toId].sort();
  if (state.friendships.some((friendship) => (
    friendship.members[0] === pair[0] && friendship.members[1] === pair[1]
  ))) {
    return { status: 'friends', request: null };
  }

  const existingRequest = state.requests.find((request) => (
    request.status === 'pending'
    && ((request.fromId === fromId && request.toId === toId)
      || (request.fromId === toId && request.toId === fromId))
  ));
  if (existingRequest) {
    return {
      status: existingRequest.fromId === fromId ? 'sent' : 'incoming',
      request: existingRequest,
    };
  }

  const now = new Date().toISOString();
  const request = {
    id: createId(),
    fromId,
    toId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  writeFriendState({ ...state, requests: [...state.requests, request] });
  return { status: 'sent', request };
}

export function acceptFriendRequest(requestId, accountId) {
  const state = readFriendState();
  const request = state.requests.find((item) => (
    item.id === requestId && item.toId === accountId && item.status === 'pending'
  ));
  if (!request) throw new Error('Esta solicitação não está mais pendente.');

  const members = [request.fromId, request.toId].sort();
  const alreadyFriends = state.friendships.some((friendship) => (
    friendship.members[0] === members[0] && friendship.members[1] === members[1]
  ));
  const updatedAt = new Date().toISOString();
  const acceptedRequest = { ...request, status: 'accepted', updatedAt };
  writeFriendState({
    friendships: alreadyFriends
      ? state.friendships
      : [...state.friendships, { members, createdAt: updatedAt }],
    requests: state.requests.map((item) => (item.id === requestId ? acceptedRequest : item)),
  });
  return acceptedRequest;
}

export function declineFriendRequest(requestId, accountId) {
  const state = readFriendState();
  const request = state.requests.find((item) => (
    item.id === requestId && item.toId === accountId && item.status === 'pending'
  ));
  if (!request) throw new Error('Esta solicitação não está mais pendente.');

  const declinedRequest = { ...request, status: 'declined', updatedAt: new Date().toISOString() };
  writeFriendState({
    ...state,
    requests: state.requests.map((item) => (item.id === requestId ? declinedRequest : item)),
  });
  return declinedRequest;
}

export function subscribeToFriendState(onChange) {
  window.addEventListener(friendshipsChangedEvent, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(friendshipsChangedEvent, onChange);
    window.removeEventListener('storage', onChange);
  };
}
