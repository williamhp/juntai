import { getAccountStorageKey, getCurrentAccountId } from './accountStorage.js';

const communityMessagesStorageKey = 'juntai:community-messages';
const communityMessagesChangedEvent = 'juntai:community-messages-changed';

function isCommunityMessage(value) {
  return value
    && typeof value.id === 'string'
    && typeof value.senderId === 'string'
    && typeof value.senderName === 'string'
    && typeof value.text === 'string'
    && typeof value.sentAt === 'string'
    && typeof value.time === 'string';
}

function isCommunityThread(value) {
  return value
    && typeof value.communityId === 'string'
    && Array.isArray(value.messages)
    && value.messages.every(isCommunityMessage);
}

function readThreads(accountId = getCurrentAccountId()) {
  const scopedKey = getAccountStorageKey(communityMessagesStorageKey, accountId);
  const scopedThreads = localStorage.getItem(scopedKey);
  const storedThreads = scopedThreads === null
    ? localStorage.getItem(communityMessagesStorageKey)
    : scopedThreads;
  if (storedThreads === null) return [];

  let threads;
  try {
    threads = JSON.parse(storedThreads);
  } catch {
    throw new Error('Não foi possível ler as mensagens das comunidades salvas.');
  }
  if (!Array.isArray(threads) || threads.some((thread) => !isCommunityThread(thread))) {
    throw new Error('Os dados das mensagens das comunidades estão inválidos.');
  }
  return scopedThreads === null
    ? threads
      .map((thread) => ({
        ...thread,
        messages: thread.messages.filter((message) => message.senderId === accountId),
      }))
      .filter((thread) => thread.messages.length > 0)
    : threads;
}

function writeThreads(threads, accountId) {
  localStorage.setItem(
    getAccountStorageKey(communityMessagesStorageKey, accountId),
    JSON.stringify(threads),
  );
  window.dispatchEvent(new Event(communityMessagesChangedEvent));
}

export function readCommunityMessages(communityId, accountId = getCurrentAccountId()) {
  if (typeof communityId !== 'string' || !communityId) {
    throw new Error('Não foi possível identificar a comunidade.');
  }
  return readThreads(accountId).find((thread) => thread.communityId === communityId)?.messages || [];
}

export function sendCommunityMessage(communityId, senderId, senderName, text) {
  const normalizedText = typeof text === 'string' ? text.trim() : '';
  if (!communityId || !senderId || !normalizedText) {
    throw new Error('Escreva uma mensagem antes de enviar.');
  }

  const threads = readThreads(senderId);
  const currentThread = threads.find((thread) => thread.communityId === communityId)
    || { communityId, messages: [] };
  const sentAt = new Date();
  const message = {
    id: globalThis.crypto?.randomUUID?.() || `community-message-${Date.now()}-${Math.random()}`,
    senderId,
    senderName: typeof senderName === 'string' && senderName.trim() ? senderName.trim() : 'Usuário',
    text: normalizedText,
    sentAt: sentAt.toISOString(),
    time: sentAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  };
  const updatedThread = { ...currentThread, messages: [...currentThread.messages, message] };
  const updatedThreads = threads.some((thread) => thread.communityId === communityId)
    ? threads.map((thread) => (thread.communityId === communityId ? updatedThread : thread))
    : [...threads, updatedThread];

  writeThreads(updatedThreads, senderId);
  return message;
}

export function deleteCommunityMessage(communityId, messageId, requestingUserId) {
  const threads = readThreads(requestingUserId);
  const thread = threads.find((item) => item.communityId === communityId);
  const message = thread?.messages.find((item) => item.id === messageId);
  if (!message) throw new Error('A mensagem não foi encontrada.');
  if (message.senderId !== requestingUserId) {
    throw new Error('Só é possível excluir mensagens enviadas por você.');
  }

  const updatedThreads = threads
    .map((item) => (
      item.communityId === communityId
        ? { ...item, messages: item.messages.filter((entry) => entry.id !== messageId) }
        : item
    ))
    .filter((item) => item.communityId !== communityId || item.messages.length > 0);
  writeThreads(updatedThreads, requestingUserId);
}

export function subscribeToCommunityMessages(onChange) {
  window.addEventListener(communityMessagesChangedEvent, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(communityMessagesChangedEvent, onChange);
    window.removeEventListener('storage', onChange);
  };
}
