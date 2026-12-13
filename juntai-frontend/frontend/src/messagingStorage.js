import { createNotifications } from './notificationStorage.js';

const messagesStorageKey = 'juntai:direct-messages';
const messagesChangedEvent = 'juntai:direct-messages-changed';

function getThreadId(firstAccountId, secondAccountId) {
  return `direct:${[firstAccountId, secondAccountId].sort().join(':')}`;
}

function isMessage(value, participants) {
  return value
    && typeof value.id === 'string'
    && participants.includes(value.senderId)
    && typeof value.text === 'string'
    && typeof value.sentAt === 'string'
    && typeof value.time === 'string'
    && Array.isArray(value.readBy)
    && value.readBy.every((accountId) => participants.includes(accountId));
}

function isThread(value) {
  return value
    && Array.isArray(value.participants)
    && value.participants.length === 2
    && value.participants.every((accountId) => typeof accountId === 'string' && accountId)
    && value.id === getThreadId(value.participants[0], value.participants[1])
    && Array.isArray(value.messages)
    && value.messages.every((message) => isMessage(message, value.participants));
}

function writeThreads(threads) {
  localStorage.setItem(messagesStorageKey, JSON.stringify(threads));
  window.dispatchEvent(new Event(messagesChangedEvent));
}

export function readMessageThreads() {
  const storedThreads = localStorage.getItem(messagesStorageKey);
  if (storedThreads === null) return [];

  let threads;
  try {
    threads = JSON.parse(storedThreads);
  } catch {
    throw new Error('Não foi possível ler as conversas salvas.');
  }
  if (!Array.isArray(threads) || threads.some((thread) => !isThread(thread))) {
    throw new Error('Os dados das conversas salvas estão inválidos.');
  }
  return threads;
}

export function getDirectThreadId(firstAccountId, secondAccountId) {
  return getThreadId(firstAccountId, secondAccountId);
}

export function getMessagingContactIds(threads, friendships, accountId) {
  const contactIds = new Set();
  threads.forEach((thread) => {
    if (!thread.participants.includes(accountId)) return;
    thread.participants
      .filter((participantId) => participantId !== accountId)
      .forEach((participantId) => contactIds.add(participantId));
  });
  friendships.forEach((friendship) => {
    if (!friendship.members.includes(accountId)) return;
    friendship.members
      .filter((memberId) => memberId !== accountId)
      .forEach((memberId) => contactIds.add(memberId));
  });
  return contactIds;
}

export function sendDirectMessage(senderId, recipientId, text, actorName = 'Um usuário') {
  const normalizedText = typeof text === 'string' ? text.trim() : '';
  if (!senderId || !recipientId || senderId === recipientId || !normalizedText) {
    throw new Error('Selecione outro usuário e escreva uma mensagem.');
  }

  const participants = [senderId, recipientId].sort();
  const threadId = getThreadId(senderId, recipientId);
  const threads = readMessageThreads();
  const currentThread = threads.find((thread) => thread.id === threadId)
    || { id: threadId, participants, messages: [] };
  const sentAt = new Date();
  const message = {
    id: globalThis.crypto?.randomUUID?.() || `message-${Date.now()}-${Math.random()}`,
    senderId,
    text: normalizedText,
    sentAt: sentAt.toISOString(),
    time: sentAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    readBy: [senderId],
  };
  const updatedThread = { ...currentThread, messages: [...currentThread.messages, message] };
  const threadExists = threads.some((thread) => thread.id === threadId);
  const updatedThreads = threadExists
    ? threads.map((thread) => (thread.id === threadId ? updatedThread : thread))
    : [...threads, updatedThread];

  writeThreads(updatedThreads);
  let notificationError = '';
  try {
    createNotifications({
      recipientIds: [recipientId],
      actorId: senderId,
      actorName,
      type: 'message',
      title: 'Nova mensagem',
      message: `${actorName} enviou uma mensagem para você.`,
      path: '/mensagens',
    });
  } catch (error) {
    notificationError = error instanceof Error ? error.message : 'A mensagem foi enviada, mas não foi possível notificar o destinatário.';
  }
  return { thread: updatedThread, notificationError };
}

export function markDirectMessagesRead(threadId, accountId) {
  const threads = readMessageThreads();
  const currentThread = threads.find((thread) => thread.id === threadId);
  if (!currentThread || !currentThread.participants.includes(accountId)) return currentThread || null;

  let changed = false;
  const updatedThread = {
    ...currentThread,
    messages: currentThread.messages.map((message) => {
      if (message.senderId === accountId || message.readBy.includes(accountId)) return message;
      changed = true;
      return { ...message, readBy: [...message.readBy, accountId] };
    }),
  };
  if (changed) {
    writeThreads(threads.map((thread) => (thread.id === threadId ? updatedThread : thread)));
  }
  return updatedThread;
}

export function subscribeToDirectMessages(onChange) {
  window.addEventListener(messagesChangedEvent, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(messagesChangedEvent, onChange);
    window.removeEventListener('storage', onChange);
  };
}
