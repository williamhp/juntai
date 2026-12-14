import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authenticateGlobalAccount,
  getGlobalNotifications,
  getGlobalFeed,
  getGlobalMessageState,
  getGlobalSuggestedAccounts,
  getGlobalFriendState,
  markGlobalFriendNotificationRead,
  markGlobalNotificationRead,
  markAllGlobalNotificationsRead,
  registerGlobalAccount,
  publishGlobalNotification,
  createGlobalFeedPost,
  deleteGlobalFeedPost,
  getGlobalFeedMedia,
  sendGlobalDirectMessage,
  markGlobalConversationRead,
  sendGlobalFriendRequest,
  updateGlobalUserPresence,
  uploadGlobalFeedMedia,
} from './accountApi.js';

test('global registration sends the password verifier over the API and normalizes its id', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ account: { id: 42, name: 'Ana Silva' } }), { status: 201 });
  };

  try {
    const account = await registerGlobalAccount({
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
    }, 'https://api.example.com/');

    assert.equal(requestUrl, 'https://api.example.com/api/users');
    assert.equal(requestBody.email, 'ana@example.com');
    assert.equal(requestBody.passwordHash, 'b'.repeat(64));
    assert.deepEqual(account, { id: '42', name: 'Ana Silva' });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global authentication sends the login credentials and returns the canonical account verifier', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      account: {
        id: 42,
        name: 'Ana Silva',
        email: 'ana@example.com',
        salt: 'a'.repeat(32),
        passwordHash: 'b'.repeat(64),
      },
    }), { status: 200 });
  };

  try {
    const account = await authenticateGlobalAccount('ana@example.com', 'strong-password', 'https://api.example.com');

    assert.equal(requestUrl, 'https://api.example.com/api/users/authenticate');
    assert.deepEqual(requestBody, { email: 'ana@example.com', password: 'strong-password' });
    assert.deepEqual(account, {
      id: '42',
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions normalize account ids and offline state', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accounts: [{ id: 42, name: 'Ana Silva' }],
    }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('7', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions?excludeId=7');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: false }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions omit legacy non-numeric account ids', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({ accounts: [{ id: 42, name: 'Ana Silva' }] }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('account-legacy-123', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: false }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions exclude legacy accounts by email and include online state', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accounts: [{ id: 42, name: 'Ana Silva', online: true }],
    }), { status: 200 });
  };

  try {
    const accounts = await getGlobalSuggestedAccounts('ana@example.com', 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/suggestions?excludeEmail=ana%40example.com');
    assert.deepEqual(accounts, [{ id: '42', name: 'Ana Silva', online: true }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global suggestions reject non-numeric legacy account ids', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    accounts: [{ id: 'legacy-account-1', name: 'Conta local' }],
  }), { status: 200 });

  try {
    await assert.rejects(
      getGlobalSuggestedAccounts('ana@example.com', 'https://api.example.com'),
      /lista global de usuários retornada pelo servidor é inválida/,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('presence heartbeat sends the signed-in account verifier', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ status: 'online' }), { status: 200 });
  };

  try {
    await updateGlobalUserPresence({
      email: 'ana@example.com',
      passwordVerifier: `pbkdf2$120000$sha256$${'a'.repeat(32)}$${'b'.repeat(64)}`,
    }, 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/users/presence');
    assert.equal(requestBody.email, 'ana@example.com');
    assert.match(requestBody.passwordVerifier, /^pbkdf2\$/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('presence heartbeat registers a local-only account without sending its password', async () => {
  const previousFetch = globalThis.fetch;
  const requestUrls = [];
  let registrationBody;
  globalThis.fetch = async (url, options) => {
    requestUrls.push(url);
    const body = JSON.parse(options.body);
    if (url.endsWith('/api/users/presence') && requestUrls.filter((item) => item.endsWith('/api/users/presence')).length === 1) {
      return new Response(JSON.stringify({ erro: 'Conta não encontrada.' }), { status: 401 });
    }
    if (url.endsWith('/api/users')) {
      registrationBody = body;
      return new Response(JSON.stringify({ account: { id: 43, name: body.name } }), { status: 201 });
    }
    return new Response(JSON.stringify({ status: 'online' }), { status: 200 });
  };

  try {
    await updateGlobalUserPresence({
      name: 'Ana Silva',
      email: 'ana@example.com',
      salt: 'a'.repeat(32),
      passwordHash: 'b'.repeat(64),
      passwordVerifier: `pbkdf2$120000$sha256$${'a'.repeat(32)}$${'b'.repeat(64)}`,
    }, 'https://api.example.com');

    assert.deepEqual(requestUrls, [
      'https://api.example.com/api/users/presence',
      'https://api.example.com/api/users',
      'https://api.example.com/api/users/presence',
    ]);
    assert.equal(registrationBody.password, undefined);
    assert.equal(registrationBody.passwordHash, 'b'.repeat(64));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('friend state uses authenticated global requests and normalizes ids', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      accountId: 7,
      requests: [{
        id: '21',
        fromId: '8',
        toId: '7',
        status: 'pending',
        createdAt: '2026-12-13T10:00:00.000Z',
        updatedAt: '2026-12-13T10:00:00.000Z',
      }],
      friendships: [{ members: ['7', '9'], createdAt: '2026-12-12T10:00:00.000Z' }],
      notifications: [],
    }), { status: 200 });
  };

  try {
    const state = await getGlobalFriendState({
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    }, 'https://api.example.com');

    assert.equal(requestUrl, 'https://api.example.com/api/friend-requests/state');
    assert.equal(requestBody.email, 'ana@example.com');
    assert.equal(state.accountId, '7');
    assert.equal(state.requests[0].fromId, '8');
    assert.deepEqual(state.friendships[0].members, ['7', '9']);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global feed loads only validated posts and normalizes display fields', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accountId: 7,
      posts: [{
        id: 'post-a',
        ownerId: '8',
        author: 'Will Derek',
        email: 'will@example.com',
        content: 'Olá!',
        createdAt: '2026-12-13T10:00:00.000Z',
        mood: null,
        sourceType: 'friend',
        sourceName: 'Amigos',
        attachments: [{
          id: 'media-a',
          type: 'video',
          name: 'video.mp4',
          mimeType: 'video/mp4',
        }],
      }],
    }), { status: 200 });
  };

  try {
    const state = await getGlobalFeed({
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    }, 'https://api.example.com');
    assert.equal(requestUrl, 'https://api.example.com/api/feed/state');
    assert.equal(state.accountId, '7');
    assert.deepEqual(state.posts[0], {
      id: 'post-a',
      ownerId: '8',
      author: 'Will Derek',
      email: 'will@example.com',
      content: 'Olá!',
      createdAt: '2026-12-13T10:00:00.000Z',
      mood: null,
      sourceType: 'friend',
      sourceName: 'Amigos',
      likes: 0,
      comments: 0,
      attachments: [{
        id: 'media-a',
        type: 'video',
        name: 'video.mp4',
        mimeType: 'video/mp4',
        remote: true,
      }],
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global feed creates and deletes posts using account credentials', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body });
    if (url.endsWith('/api/feed/posts')) {
      return new Response(JSON.stringify({
        post: {
          id: body.clientId,
          ownerId: '7',
          author: 'Ana Silva',
          email: body.email,
          content: body.content,
          createdAt: '2026-12-13T10:00:00.000Z',
          mood: body.mood,
          sourceType: 'friend',
          sourceName: 'Amigos',
          attachments: body.attachments,
        },
      }), { status: 201 });
    }
    return new Response(JSON.stringify({ status: 'deleted' }), { status: 200 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    const attachment = {
      id: 'media-a',
      type: 'video',
      name: 'video.mp4',
      mimeType: 'video/mp4',
    };
    const post = await createGlobalFeedPost(credentials, {
      clientId: 'post-a',
      content: 'Olá!',
      mood: null,
      attachments: [attachment],
    }, 'https://api.example.com');
    await deleteGlobalFeedPost(credentials, post.id, 'https://api.example.com');
    assert.equal(requests[0].url, 'https://api.example.com/api/feed/posts');
    assert.equal(requests[0].body.email, credentials.email);
    assert.equal(requests[0].body.content, 'Olá!');
    assert.deepEqual(requests[0].body.attachments, [attachment]);
    assert.deepEqual(post.attachments, [{ ...attachment, remote: true }]);
    assert.equal(requests[1].url, 'https://api.example.com/api/feed/posts/delete');
    assert.equal(requests[1].body.clientId, 'post-a');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global feed uploads media and retrieves it with authenticated requests', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    if (options.method === 'POST') {
      return new Response(JSON.stringify({ status: 'uploaded' }), { status: 200 });
    }
    return new Response(new Blob(['video bytes'], { type: 'video/mp4' }), { status: 200 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    const attachment = {
      id: 'media-a',
      type: 'video',
      name: 'video.mp4',
      mimeType: 'video/mp4',
    };
    await uploadGlobalFeedMedia(
      credentials,
      'post-a',
      attachment,
      new Blob(['video bytes'], { type: 'video/mp4' }),
      'https://api.example.com',
    );
    const media = await getGlobalFeedMedia(
      credentials,
      '7',
      'post-a',
      attachment.id,
      'https://api.example.com',
    );
    assert.equal(requests[0].url, 'https://api.example.com/api/feed/media/post-a/media-a');
    assert.equal(requests[0].options.headers['X-Juntai-Email'], credentials.email);
    assert.equal(requests[0].options.headers['Content-Type'], 'video/mp4');
    assert.equal(requests[0].options.body.size, 11);
    assert.equal(requests[1].url, 'https://api.example.com/api/feed/posts/7/post-a/media/media-a');
    assert.equal(requests[1].options.headers['X-Juntai-Verifier'], credentials.passwordVerifier);
    assert.equal(media.type, 'video/mp4');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global feed rejects media larger than 10 MB before uploading', async () => {
  const previousFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response(JSON.stringify({ status: 'uploaded' }), { status: 200 });
  };
  try {
    await assert.rejects(
      uploadGlobalFeedMedia(
        { email: 'ana@example.com', passwordVerifier: 'pbkdf2$120000$sha256$' },
        'post-a',
        { id: 'media-a', type: 'video', name: 'video.mp4', mimeType: 'video/mp4' },
        new Blob([new Uint8Array(10 * 1024 * 1024 + 1)], { type: 'video/mp4' }),
        'https://api.example.com',
      ),
      /até 10 MB/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('sending and reading friend requests use authenticated API endpoints', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ status: 'sent' }), { status: 200 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    const result = await sendGlobalFriendRequest(credentials, 8, 'https://api.example.com');
    await markGlobalFriendNotificationRead(credentials, 'friend-request:21', 'https://api.example.com');

    assert.deepEqual(result, { status: 'sent' });
    assert.equal(requests[0].url, 'https://api.example.com/api/friend-requests');
    assert.equal(requests[0].body.recipientId, '8');
    assert.equal(requests[1].url, 'https://api.example.com/api/friend-requests/notifications/read');
    assert.equal(requests[1].body.notificationId, 'friend-request:21');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('friend request does not send invalid or out-of-range account ids', async () => {
  const previousFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response(JSON.stringify({ status: 'sent' }), { status: 200 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    await assert.rejects(
      sendGlobalFriendRequest(credentials, 'legacy-account-1', 'https://api.example.com'),
      /identificador do destinatário é inválido/,
    );
    await assert.rejects(
      sendGlobalFriendRequest(credentials, 2147483648, 'https://api.example.com'),
      /identificador do destinatário é inválido/,
    );
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global messaging loads friend contacts and normalizes message ids', async () => {
  const previousFetch = globalThis.fetch;
  let requestUrl = '';
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return new Response(JSON.stringify({
      accountId: 7,
      contacts: [{ id: 8, name: 'Will Derek', email: 'will@example.com' }],
      messages: [{
        id: 101,
        senderId: 8,
        recipientId: 7,
        text: 'Olá!',
        sentAt: '2026-12-13T20:00:00.000Z',
        time: '17:00',
        readAt: null,
      }],
    }), { status: 200 });
  };

  try {
    const state = await getGlobalMessageState({
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    }, 'https://api.example.com');

    assert.equal(requestUrl, 'https://api.example.com/api/messages/state');
    assert.equal(state.accountId, '7');
    assert.equal(state.contacts[0].id, '8');
    assert.equal(state.messages[0].id, '101');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global messaging sends and marks a friend conversation as read', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    if (url.endsWith('/api/messages')) {
      return new Response(JSON.stringify({
        message: {
          id: 101,
          senderId: '7',
          recipientId: '8',
          text: 'Olá!',
          sentAt: '2026-12-13T20:00:00.000Z',
          time: '17:00',
          readAt: null,
        },
      }), { status: 201 });
    }
    return new Response(JSON.stringify({ status: 'read' }), { status: 200 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    const message = await sendGlobalDirectMessage(credentials, 8, ' Olá! ', 'https://api.example.com');
    await markGlobalConversationRead(credentials, 8, 'https://api.example.com');

    assert.equal(message.id, '101');
    assert.equal(requests[0].url, 'https://api.example.com/api/messages');
    assert.equal(requests[0].body.text, 'Olá!');
    assert.equal(requests[0].body.recipientId, '8');
    assert.equal(requests[1].url, 'https://api.example.com/api/messages/read');
    assert.equal(requests[1].body.otherAccountId, '8');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global notifications load media events and send read actions to the server', async () => {
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    if (url.endsWith('/api/notifications/state')) {
      return new Response(JSON.stringify({
        notifications: [{
          id: 'global-notification:19',
          recipientId: '7',
          actorId: '8',
          actorName: 'Will Derek',
          type: 'video',
          title: 'Novo vídeo na biblioteca',
          message: 'Will Derek adicionou um vídeo.',
          path: '/videos',
          createdAt: '2026-12-13T20:00:00.000Z',
          time: '13 de dez., 17:00',
          readAt: null,
        }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ sent: 1, status: 'read' }), { status: 201 });
  };

  try {
    const credentials = {
      email: 'ana@example.com',
      passwordVerifier: 'pbkdf2$120000$sha256$',
    };
    const notifications = await getGlobalNotifications(credentials, 'https://api.example.com');
    const sent = await publishGlobalNotification(credentials, {
      type: 'music',
      title: 'Nova música',
      message: 'Ana adicionou uma música.',
      path: '/musicas',
    }, 'https://api.example.com');
    await markGlobalNotificationRead(credentials, 'global-notification:19', 'https://api.example.com');
    await markAllGlobalNotificationsRead(credentials, 'https://api.example.com');

    assert.equal(notifications[0].type, 'video');
    assert.equal(sent, 1);
    assert.equal(requests[1].url, 'https://api.example.com/api/notifications');
    assert.equal(requests[1].body.type, 'music');
    assert.equal(requests[2].body.notificationId, 'global-notification:19');
    assert.equal(requests[3].url, 'https://api.example.com/api/notifications/read-all');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('global registration reports API validation errors', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ erro: 'Já existe uma conta cadastrada com este e-mail.' }),
    { status: 409 },
  );

  try {
    await assert.rejects(
      registerGlobalAccount({
        name: 'Ana Silva',
        email: 'ana@example.com',
        salt: 'a'.repeat(32),
        passwordHash: 'b'.repeat(64),
      }, 'https://api.example.com'),
      /Já existe uma conta cadastrada com este e-mail/,
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
});
