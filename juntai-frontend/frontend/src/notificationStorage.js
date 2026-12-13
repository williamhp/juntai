import { useEffect, useState } from 'react';

const notificationsStorageKey = 'juntai:notifications';
const notificationsChangedEvent = 'juntai:notifications-changed';
const notificationTypes = ['message', 'post', 'community', 'friend', 'reaction', 'system'];

function isNotification(value) {
  return value
    && typeof value.id === 'string'
    && typeof value.recipientId === 'string'
    && typeof value.actorId === 'string'
    && typeof value.actorName === 'string'
    && notificationTypes.includes(value.type)
    && typeof value.title === 'string'
    && typeof value.message === 'string'
    && typeof value.path === 'string'
    && typeof value.createdAt === 'string'
    && typeof value.time === 'string'
    && (value.readAt === null || typeof value.readAt === 'string');
}

function readAllNotifications() {
  const storedNotifications = localStorage.getItem(notificationsStorageKey);
  if (storedNotifications === null) return [];

  let notifications;
  try {
    notifications = JSON.parse(storedNotifications);
  } catch {
    throw new Error('Não foi possível ler as notificações salvas.');
  }
  if (!Array.isArray(notifications) || notifications.some((item) => !isNotification(item))) {
    throw new Error('Os dados das notificações salvas estão inválidos.');
  }
  return notifications;
}

function saveNotifications(notifications) {
  localStorage.setItem(notificationsStorageKey, JSON.stringify(notifications));
  window.dispatchEvent(new Event(notificationsChangedEvent));
}

export function getNotifications(accountId) {
  if (!accountId) return [];
  return readAllNotifications()
    .filter((notification) => notification.recipientId === accountId)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

export function createNotifications({ recipientIds, actorId, actorName, type, title, message, path }) {
  if (!Array.isArray(recipientIds) || !actorId || !actorName || !notificationTypes.includes(type)
    || !title || !message || typeof path !== 'string' || !path.startsWith('/')) {
    throw new Error('Os dados desta notificação são inválidos.');
  }

  const recipients = [...new Set(recipientIds)]
    .filter((recipientId) => typeof recipientId === 'string' && recipientId && recipientId !== actorId);
  if (!recipients.length) return [];

  const notifications = readAllNotifications();
  const now = new Date();
  const createdAt = now.toISOString();
  const time = now.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const additions = recipients.map((recipientId) => ({
    id: globalThis.crypto?.randomUUID?.() || `notification-${Date.now()}-${Math.random()}`,
    recipientId,
    actorId,
    actorName,
    type,
    title,
    message,
    path,
    createdAt,
    time,
    readAt: null,
  }));
  const notificationCounts = new Map();
  const retainedNotifications = [...notifications, ...additions]
    .reverse()
    .filter((notification) => {
      const count = notificationCounts.get(notification.recipientId) || 0;
      if (count >= 100) return false;
      notificationCounts.set(notification.recipientId, count + 1);
      return true;
    })
    .reverse();

  saveNotifications(retainedNotifications);
  return additions;
}

export function markNotificationRead(notificationId, accountId) {
  const notifications = readAllNotifications();
  const target = notifications.find((item) => item.id === notificationId && item.recipientId === accountId);
  if (!target || target.readAt) return;

  const updatedNotifications = notifications.map((item) => (
    item.id === notificationId ? { ...item, readAt: new Date().toISOString() } : item
  ));
  saveNotifications(updatedNotifications);
}

export function markAllNotificationsRead(accountId) {
  if (!accountId) return;
  const notifications = readAllNotifications();
  const readAt = new Date().toISOString();
  let changed = false;
  const updatedNotifications = notifications.map((item) => {
    if (item.recipientId !== accountId || item.readAt) return item;
    changed = true;
    return { ...item, readAt };
  });
  if (changed) saveNotifications(updatedNotifications);
}

export function useNotifications(accountId) {
  const [notificationState, setNotificationState] = useState(() => {
    try {
      return { items: getNotifications(accountId), error: '' };
    } catch (error) {
      return {
        items: [],
        error: error instanceof Error ? error.message : 'Não foi possível carregar as notificações.',
      };
    }
  });

  useEffect(() => {
    const refresh = () => {
      try {
        setNotificationState({ items: getNotifications(accountId), error: '' });
      } catch (error) {
        setNotificationState({
          items: [],
          error: error instanceof Error ? error.message : 'Não foi possível atualizar as notificações.',
        });
      }
    };
    window.addEventListener(notificationsChangedEvent, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(notificationsChangedEvent, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [accountId]);

  return {
    notifications: notificationState.items,
    error: notificationState.error,
    unreadCount: notificationState.items.filter((item) => !item.readAt).length,
  };
}
