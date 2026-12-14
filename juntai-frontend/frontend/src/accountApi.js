const apiBaseUrl = (import.meta.env?.VITE_API_BASE_URL || '')
  .replace(/\/+$/, '');

async function requestJson(path, options, baseUrl = apiBaseUrl) {
  const resolvedBaseUrl = baseUrl.replace(/\/+$/, '');
  if (!resolvedBaseUrl) {
    throw new Error('Configure VITE_API_BASE_URL com o endereço do backend para usar contas globais.');
  }

  let response;
  try {
    response = await fetch(`${resolvedBaseUrl}${path}`, options);
  } catch {
    throw new Error('Não foi possível conectar ao servidor de contas.');
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('O servidor de contas retornou uma resposta inválida.');
  }

  if (!response.ok) {
    const error = new Error(result.erro || 'Não foi possível concluir a operação de conta.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function registerGlobalAccount({ name, email, salt, passwordHash }, baseUrl) {
  const result = await requestJson('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, salt, passwordHash }),
  }, baseUrl);

  if (!result.account || (typeof result.account.id !== 'string' && typeof result.account.id !== 'number')) {
    throw new Error('O servidor não retornou o identificador da conta.');
  }

  return {
    id: String(result.account.id),
    name: result.account.name,
  };
}

export async function authenticateGlobalAccount(email, password, baseUrl) {
  const result = await requestJson('/api/users/authenticate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  }, baseUrl);

  if (
    !result.account
    || (typeof result.account.id !== 'string' && typeof result.account.id !== 'number')
    || typeof result.account.name !== 'string'
    || typeof result.account.email !== 'string'
    || !/^[a-f\d]{32}$/i.test(result.account.salt)
    || !/^[a-f\d]{64}$/i.test(result.account.passwordHash)
  ) {
    throw new Error('O servidor não retornou os dados da conta global.');
  }

  return {
    id: String(result.account.id),
    name: result.account.name,
    email: result.account.email,
    salt: result.account.salt,
    passwordHash: result.account.passwordHash,
  };
}

export async function getGlobalSuggestedAccounts(excludeAccount, baseUrl) {
  const exclusionParameter = typeof excludeAccount === 'string'
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(excludeAccount)
    ? `excludeEmail=${encodeURIComponent(excludeAccount)}`
    : typeof excludeAccount === 'string' && /^\d+$/.test(excludeAccount)
      && Number.isSafeInteger(Number(excludeAccount))
      && Number(excludeAccount) >= 1
      && Number(excludeAccount) <= 2147483647
      ? `excludeId=${encodeURIComponent(excludeAccount)}`
      : '';
  const query = exclusionParameter ? `?${exclusionParameter}` : '';
  const result = await requestJson(`/api/users/suggestions${query}`, undefined, baseUrl);

  if (!Array.isArray(result.accounts) || result.accounts.some((account) => (
    !account
    || (typeof account.id !== 'string' && typeof account.id !== 'number')
    || !/^\d+$/.test(String(account.id))
    || !Number.isSafeInteger(Number(account.id))
    || Number(account.id) < 1
    || Number(account.id) > 2147483647
    || typeof account.name !== 'string'
    || (account.online !== undefined && typeof account.online !== 'boolean')
  ))) {
    throw new Error('A lista global de usuários retornada pelo servidor é inválida.');
  }

  return result.accounts.map((account) => ({
    id: String(account.id),
    name: account.name,
    online: account.online === true,
  }));
}

export async function updateGlobalUserPresence(credentials, baseUrl) {
  const updatePresence = () => requestJson('/api/users/presence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: credentials.email,
      passwordVerifier: credentials.passwordVerifier,
    }),
  }, baseUrl);

  try {
    return await updatePresence();
  } catch (error) {
    if (error.status !== 401) throw error;

    await registerGlobalAccount({
      name: credentials.name,
      email: credentials.email,
      salt: credentials.salt,
      passwordHash: credentials.passwordHash,
    }, baseUrl);
    return updatePresence();
  }
}

function friendRequestCredentials(credentials) {
  if (!credentials?.email || !credentials?.passwordVerifier) {
    throw new Error('Não foi possível identificar sua conta para acessar as amizades.');
  }
  return {
    email: credentials.email,
    passwordVerifier: credentials.passwordVerifier,
  };
}

function isValidFriendState(result) {
  return result
    && (typeof result.accountId === 'string' || typeof result.accountId === 'number')
    && Array.isArray(result.requests)
    && result.requests.every((request) => (
      request
      && typeof request.id === 'string'
      && typeof request.fromId === 'string'
      && typeof request.toId === 'string'
      && ['pending'].includes(request.status)
      && typeof request.createdAt === 'string'
      && typeof request.updatedAt === 'string'
    ))
    && Array.isArray(result.friendships)
    && result.friendships.every((friendship) => (
      friendship
      && Array.isArray(friendship.members)
      && friendship.members.length === 2
      && friendship.members.every((id) => typeof id === 'string')
      && typeof friendship.createdAt === 'string'
    ))
    && Array.isArray(result.notifications)
    && result.notifications.every((notification) => (
      notification
      && typeof notification.id === 'string'
      && typeof notification.recipientId === 'string'
      && typeof notification.actorId === 'string'
      && typeof notification.actorName === 'string'
      && notification.type === 'friend'
      && typeof notification.title === 'string'
      && typeof notification.message === 'string'
      && typeof notification.path === 'string'
      && typeof notification.createdAt === 'string'
      && typeof notification.time === 'string'
      && (notification.readAt === null || typeof notification.readAt === 'string')
    ));
}

export async function getGlobalFriendState(credentials, baseUrl) {
  const result = await requestJson('/api/friend-requests/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(friendRequestCredentials(credentials)),
  }, baseUrl);

  if (!isValidFriendState(result)) {
    throw new Error('O estado global das amizades retornado pelo servidor é inválido.');
  }

  return {
    ...result,
    accountId: String(result.accountId),
    requests: result.requests.map((request) => ({
      ...request,
      id: String(request.id),
      fromId: String(request.fromId),
      toId: String(request.toId),
    })),
    friendships: result.friendships.map((friendship) => ({
      ...friendship,
      members: friendship.members.map(String),
    })),
  };
}

function isValidGlobalFeedPost(post) {
  return post
    && typeof post.id === 'string'
    && /^[\w.:-]{1,80}$/.test(post.id)
    && typeof post.ownerId === 'string'
    && /^\d+$/.test(post.ownerId)
    && typeof post.author === 'string'
    && typeof post.email === 'string'
    && typeof post.content === 'string'
    && typeof post.createdAt === 'string'
    && Number.isFinite(Date.parse(post.createdAt))
    && post.sourceType === 'friend'
    && post.sourceName === 'Amigos'
    && (post.attachments === undefined || (
      Array.isArray(post.attachments)
      && post.attachments.length <= 3
      && post.attachments.every(isValidGlobalFeedAttachment)
    ))
    && (post.mood === null || (
      post.mood
      && typeof post.mood.emoji === 'string'
      && typeof post.mood.label === 'string'
    ));
}

function isValidGlobalFeedAttachment(attachment) {
  const allowedMimeTypes = {
    photo: /^(image\/(avif|bmp|gif|jpeg|png|webp))$/,
    video: /^(video\/(mp4|webm|quicktime))$/,
    music: /^(audio\/(aac|flac|mp4|mpeg|ogg|opus|wav|webm|x-wav))$/,
  };
  return attachment
    && typeof attachment.id === 'string'
    && /^[\w.:-]{1,80}$/.test(attachment.id)
    && Object.prototype.hasOwnProperty.call(allowedMimeTypes, attachment.type)
    && typeof attachment.name === 'string'
    && attachment.name.trim().length > 0
    && attachment.name.length <= 180
    && typeof attachment.mimeType === 'string'
    && allowedMimeTypes[attachment.type].test(attachment.mimeType);
}

function normalizeGlobalFeedPost(post) {
  return {
    ...post,
    likes: 0,
    comments: 0,
    attachments: (post.attachments || []).map((attachment) => ({
      ...attachment,
      remote: true,
    })),
  };
}

export async function getGlobalFeed(credentials, baseUrl) {
  const result = await requestJson('/api/feed/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(friendRequestCredentials(credentials)),
  }, baseUrl);
  if (
    !result
    || !/^\d+$/.test(String(result.accountId))
    || !Array.isArray(result.posts)
    || result.posts.some((post) => !isValidGlobalFeedPost(post))
  ) {
    throw new Error('O Feed global retornado pelo servidor é inválido.');
  }
  return {
    accountId: String(result.accountId),
    posts: result.posts.map(normalizeGlobalFeedPost),
  };
}

export async function createGlobalFeedPost(
  credentials,
  { clientId, content, mood, attachments = [] },
  baseUrl,
) {
  if (
    typeof clientId !== 'string'
    || !/^[\w.:-]{1,80}$/.test(clientId)
    || typeof content !== 'string'
    || content.trim().length > 2000
    || (!content.trim() && !mood)
    || (mood && (
      typeof mood.emoji !== 'string'
      || mood.emoji.length > 16
      || typeof mood.label !== 'string'
      || !mood.label.trim()
      || mood.label.length > 50
    ))
    || !Array.isArray(attachments)
    || attachments.length > 3
    || attachments.some((attachment) => (
      !isValidGlobalFeedAttachment(attachment)
      || !attachment.name.trim()
      || attachment.name.length > 180
    ))
  ) {
    throw new Error('Os dados da publicação global são inválidos.');
  }
  const result = await requestJson('/api/feed/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...friendRequestCredentials(credentials),
      clientId,
      content,
      mood: mood || null,
      attachments: attachments.map(({ id, type, name, mimeType }) => ({
        id,
        type,
        name: name.trim(),
        mimeType,
      })),
    }),
  }, baseUrl);
  if (!result || !isValidGlobalFeedPost(result.post)) {
    throw new Error('O servidor não confirmou a publicação no Feed.');
  }
  return normalizeGlobalFeedPost(result.post);
}

function globalMediaCredentials(credentials) {
  const validCredentials = friendRequestCredentials(credentials);
  return {
    'X-Juntai-Email': validCredentials.email,
    'X-Juntai-Verifier': validCredentials.passwordVerifier,
  };
}

export async function uploadGlobalFeedMedia(credentials, postId, attachment, file, baseUrl) {
  if (
    typeof postId !== 'string'
    || !/^[\w.:-]{1,80}$/.test(postId)
    || !attachment
    || typeof attachment.id !== 'string'
    || !/^[\w.:-]{1,80}$/.test(attachment.id)
    || !(file instanceof Blob)
    || file.size < 1
    || file.size > 10 * 1024 * 1024
    || !isValidGlobalFeedAttachment(attachment)
  ) {
    throw new Error('O arquivo deve ter até 10 MB e corresponder a um anexo válido.');
  }
  const resolvedBaseUrl = (baseUrl || apiBaseUrl).replace(/\/+$/, '');
  if (!resolvedBaseUrl) {
    throw new Error('Configure VITE_API_BASE_URL com o endereço do backend para enviar arquivos.');
  }
  let response;
  try {
    response = await fetch(
      `${resolvedBaseUrl}/api/feed/media/${encodeURIComponent(postId)}/${encodeURIComponent(attachment.id)}`,
      {
        method: 'POST',
        headers: {
          ...globalMediaCredentials(credentials),
          'Content-Type': attachment.mimeType,
        },
        body: file,
      },
    );
  } catch {
    throw new Error('Não foi possível conectar ao servidor para enviar o arquivo.');
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('O servidor retornou uma resposta inválida ao enviar o arquivo.');
  }
  if (!response.ok) {
    throw new Error(result.erro || 'Não foi possível enviar o arquivo.');
  }
  if (result.status !== 'uploaded') {
    throw new Error('O servidor não confirmou o envio do arquivo.');
  }
}

export async function getGlobalFeedMedia(credentials, authorId, postId, attachmentId, baseUrl) {
  if (
    !/^\d+$/.test(String(authorId))
    || !/^[\w.:-]{1,80}$/.test(String(postId))
    || !/^[\w.:-]{1,80}$/.test(String(attachmentId))
  ) {
    throw new Error('O identificador do arquivo é inválido.');
  }
  const resolvedBaseUrl = (baseUrl || apiBaseUrl).replace(/\/+$/, '');
  if (!resolvedBaseUrl) {
    throw new Error('Configure VITE_API_BASE_URL com o endereço do backend para abrir arquivos.');
  }
  let response;
  try {
    response = await fetch(
      `${resolvedBaseUrl}/api/feed/posts/${encodeURIComponent(authorId)}/${encodeURIComponent(postId)}/media/${encodeURIComponent(attachmentId)}`,
      { headers: globalMediaCredentials(credentials) },
    );
  } catch {
    throw new Error('Não foi possível conectar ao servidor para carregar o arquivo.');
  }
  if (!response.ok) {
    let message = 'Não foi possível carregar o arquivo da publicação.';
    try {
      const result = await response.json();
      message = result.erro || message;
    } catch {
      // Keep the actionable default when the server does not return JSON.
    }
    throw new Error(message);
  }
  return response.blob();
}

export async function deleteGlobalFeedPost(credentials, clientId, baseUrl) {
  if (typeof clientId !== 'string' || !/^[\w.:-]{1,80}$/.test(clientId)) {
    throw new Error('O identificador da publicação é inválido.');
  }
  return requestJson('/api/feed/posts/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...friendRequestCredentials(credentials),
      clientId,
    }),
  }, baseUrl);
}

export async function sendGlobalFriendRequest(credentials, recipientId, baseUrl) {
  const numericRecipientId = Number(recipientId);
  if (
    !/^\d+$/.test(String(recipientId))
    || !Number.isSafeInteger(numericRecipientId)
    || numericRecipientId < 1
    || numericRecipientId > 2147483647
  ) {
    throw new Error('O identificador do destinatário é inválido.');
  }
  const result = await requestJson('/api/friend-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...friendRequestCredentials(credentials),
      recipientId: String(recipientId),
    }),
  }, baseUrl);
  if (!['sent', 'incoming', 'friends'].includes(result.status)) {
    throw new Error('O servidor retornou um estado de solicitação inválido.');
  }
  return result;
}

export async function respondToGlobalFriendRequest(credentials, requestId, action, baseUrl) {
  if (!/^\d+$/.test(String(requestId)) || !['accept', 'decline'].includes(action)) {
    throw new Error('A solicitação de amizade selecionada é inválida.');
  }
  return requestJson(`/api/friend-requests/${encodeURIComponent(requestId)}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(friendRequestCredentials(credentials)),
  }, baseUrl);
}

export async function markGlobalFriendNotificationRead(credentials, notificationId, baseUrl) {
  return requestJson('/api/friend-requests/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...friendRequestCredentials(credentials),
      notificationId,
    }),
  }, baseUrl);
}

export async function markAllGlobalFriendNotificationsRead(credentials, baseUrl) {
  return requestJson('/api/friend-requests/notifications/read-all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(friendRequestCredentials(credentials)),
  }, baseUrl);
}

function messageRequestCredentials(credentials) {
  if (!credentials?.email || !credentials?.passwordVerifier) {
    throw new Error('Não foi possível identificar sua conta para acessar as mensagens.');
  }
  return {
    email: credentials.email,
    passwordVerifier: credentials.passwordVerifier,
  };
}

function isValidMessageState(result) {
  return result
    && (typeof result.accountId === 'string' || typeof result.accountId === 'number')
    && Array.isArray(result.contacts)
    && result.contacts.every((contact) => (
      contact
      && (typeof contact.id === 'string' || typeof contact.id === 'number')
      && typeof contact.name === 'string'
      && typeof contact.email === 'string'
    ))
    && Array.isArray(result.messages)
    && result.messages.every((message) => (
      message
      && (typeof message.id === 'string' || typeof message.id === 'number')
      && (typeof message.senderId === 'string' || typeof message.senderId === 'number')
      && (typeof message.recipientId === 'string' || typeof message.recipientId === 'number')
      && typeof message.text === 'string'
      && typeof message.sentAt === 'string'
      && typeof message.time === 'string'
      && (message.readAt === null || typeof message.readAt === 'string')
    ));
}

export async function getGlobalMessageState(credentials, baseUrl) {
  const result = await requestJson('/api/messages/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(messageRequestCredentials(credentials)),
  }, baseUrl);
  if (!isValidMessageState(result)) {
    throw new Error('O estado global das mensagens retornado pelo servidor é inválido.');
  }

  return {
    accountId: String(result.accountId),
    contacts: result.contacts.map((contact) => ({
      id: String(contact.id),
      name: contact.name,
      email: contact.email,
    })),
    messages: result.messages.map((message) => ({
      ...message,
      id: String(message.id),
      senderId: String(message.senderId),
      recipientId: String(message.recipientId),
    })),
  };
}

export async function sendGlobalDirectMessage(credentials, recipientId, text, baseUrl) {
  if (!/^\d+$/.test(String(recipientId)) || typeof text !== 'string' || !text.trim()) {
    throw new Error('Selecione um amigo e escreva uma mensagem.');
  }
  const result = await requestJson('/api/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...messageRequestCredentials(credentials),
      recipientId: String(recipientId),
      text: text.trim(),
    }),
  }, baseUrl);
  if (!result.message || !isValidMessageState({
    accountId: result.message.senderId,
    contacts: [],
    messages: [result.message],
  })) {
    throw new Error('O servidor não retornou a mensagem enviada.');
  }
  return {
    ...result.message,
    id: String(result.message.id),
    senderId: String(result.message.senderId),
    recipientId: String(result.message.recipientId),
  };
}

export async function markGlobalConversationRead(credentials, otherAccountId, baseUrl) {
  if (!/^\d+$/.test(String(otherAccountId))) {
    throw new Error('A conversa selecionada é inválida.');
  }
  return requestJson('/api/messages/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...messageRequestCredentials(credentials),
      otherAccountId: String(otherAccountId),
    }),
  }, baseUrl);
}

function notificationCredentials(credentials) {
  if (!credentials?.email || !credentials?.passwordVerifier) {
    throw new Error('Não foi possível identificar sua conta para acessar as notificações.');
  }
  return {
    email: credentials.email,
    passwordVerifier: credentials.passwordVerifier,
  };
}

function isValidNotification(notification) {
  return notification
    && typeof notification.id === 'string'
    && typeof notification.recipientId === 'string'
    && typeof notification.actorId === 'string'
    && typeof notification.actorName === 'string'
    && ['message', 'post', 'community', 'friend', 'reaction', 'system', 'video', 'music'].includes(notification.type)
    && typeof notification.title === 'string'
    && typeof notification.message === 'string'
    && typeof notification.path === 'string'
    && typeof notification.createdAt === 'string'
    && typeof notification.time === 'string'
    && (notification.readAt === null || typeof notification.readAt === 'string');
}

export async function getGlobalNotifications(credentials, baseUrl) {
  const result = await requestJson('/api/notifications/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(notificationCredentials(credentials)),
  }, baseUrl);
  if (!Array.isArray(result.notifications) || result.notifications.some((item) => !isValidNotification(item))) {
    throw new Error('A lista global de notificações retornada pelo servidor é inválida.');
  }
  return result.notifications;
}

export async function publishGlobalNotification(credentials, {
  type,
  title,
  message,
  path,
  recipientId,
}, baseUrl) {
  if (!['post', 'reaction', 'video', 'music'].includes(type)) {
    throw new Error('O tipo desta notificação não é válido.');
  }
  const result = await requestJson('/api/notifications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...notificationCredentials(credentials),
      type,
      title,
      message,
      path,
      ...(recipientId === undefined ? {} : { recipientId: String(recipientId) }),
    }),
  }, baseUrl);
  if (!Number.isInteger(result.sent) || result.sent < 0) {
    throw new Error('O servidor não confirmou o envio das notificações.');
  }
  return result.sent;
}

export async function markGlobalNotificationRead(credentials, notificationId, baseUrl) {
  return requestJson('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...notificationCredentials(credentials),
      notificationId,
    }),
  }, baseUrl);
}

export async function markAllGlobalNotificationsRead(credentials, baseUrl) {
  return requestJson('/api/notifications/read-all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(notificationCredentials(credentials)),
  }, baseUrl);
}
