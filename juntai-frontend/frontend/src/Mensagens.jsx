import { useEffect, useState } from 'react';
import Icon from './Icon';
import { getAccountPresenceCredentials, listRegisteredAccounts } from './auth';
import { getGlobalMessageState, markGlobalConversationRead, sendGlobalDirectMessage } from './accountApi';
import { readFriendState } from './friendStorage';
import {
  getMessagingContactIds,
  getDirectThreadId,
  readMessageThreads,
} from './messagingStorage';

const contactAvatarClasses = ['avatar-rose', 'avatar-green', 'avatar-violet', 'avatar-blue'];

function getInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase('pt-BR')
    : (words[0]?.[0] || 'U').toLocaleUpperCase('pt-BR');
}

function loadMessagingData(user) {
  let accounts;
  try {
    accounts = listRegisteredAccounts();
  } catch (loadError) {
    return {
      currentAccount: null,
      contacts: [],
      threads: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar as contas.',
    };
  }

  const currentAccount = accounts.find((account) => (
    account.email.toLowerCase() === user?.email?.toLowerCase()
  ));
  if (!currentAccount) {
    return {
      currentAccount: null,
      contacts: [],
      threads: [],
      error: 'Não foi possível identificar sua conta para carregar as conversas.',
    };
  }

  try {
    const threads = readMessageThreads();
    const friendState = readFriendState();
    const contactIds = getMessagingContactIds(threads, friendState.friendships, currentAccount.id);
    return {
      currentAccount,
      contacts: accounts.filter((account) => contactIds.has(account.id)),
      threads,
      error: '',
    };
  } catch (loadError) {
    return {
      currentAccount,
      contacts: [],
      threads: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar as conversas.',
    };
  }
}

function Avatar({ conversation, small = false }) {
  return (
    <span className={`avatar ${conversation.avatarClass}${small ? ' conversation-avatar-small' : ''}`} aria-hidden="true">
      {conversation.initials}
    </span>
  );
}

function formatThreadMessage(message, currentAccountId) {
  return {
    id: message.id,
    sender: message.senderId === currentAccountId ? 'me' : 'them',
    text: message.text,
    time: message.time,
  };
}

function createGlobalMessagingData(globalState, localAccounts, email) {
  const localAccount = localAccounts.find((account) => account.email.toLowerCase() === email.toLowerCase());
  const accountById = new Map(localAccounts.map((account) => [account.id, account]));
  const currentAccount = {
    ...(localAccount || {}),
    id: globalState.accountId,
    email,
  };
  const contacts = globalState.contacts.map((contact) => ({
    ...accountById.get(contact.id),
    ...contact,
  }));
  const threadsById = new Map();
  globalState.messages.forEach((message) => {
    const participants = [message.senderId, message.recipientId].sort();
    const id = getDirectThreadId(participants[0], participants[1]);
    const thread = threadsById.get(id) || { id, participants, messages: [] };
    const readBy = [message.senderId];
    if (message.readAt) readBy.push(message.recipientId);
    thread.messages.push({
      id: message.id,
      senderId: message.senderId,
      text: message.text,
      sentAt: message.sentAt,
      time: message.time,
      readBy,
    });
    threadsById.set(id, thread);
  });
  return {
    currentAccount,
    contacts,
    threads: [...threadsById.values()],
    error: '',
  };
}

export default function Mensagens({ user }) {
  const accountId = user?.id;
  const [initialState] = useState(() => loadMessagingData(user));
  const [messageState, setMessageState] = useState(initialState);
  const [activeChatId, setActiveChatId] = useState(() => {
    if (initialState.currentAccount && initialState.contacts[0]) {
      return getDirectThreadId(initialState.currentAccount.id, initialState.contacts[0].id);
    }
    return null;
  });
  const [search, setSearch] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [draft, setDraft] = useState('');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!user?.email) return undefined;
    let isActive = true;
    const refreshMessages = async () => {
      try {
        const credentials = getAccountPresenceCredentials(user.email);
        const globalState = await getGlobalMessageState(credentials);
        const accounts = listRegisteredAccounts();
        if (isActive) setMessageState(createGlobalMessagingData(globalState, accounts, user.email));
      } catch (loadError) {
        if (!isActive) return;
        setMessageState((previous) => ({
          ...previous,
          error: loadError instanceof Error
            ? loadError.message
            : 'Não foi possível carregar as conversas globais.',
        }));
      }
    };

    refreshMessages();
    const refreshTimer = window.setInterval(refreshMessages, 10_000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [accountId, user?.email]);

  const directConversations = messageState.contacts.map((contact, index) => {
    const threadId = messageState.currentAccount
      ? getDirectThreadId(messageState.currentAccount.id, contact.id)
      : '';
    const thread = messageState.threads.find((item) => item.id === threadId);
    const messages = thread?.messages.map((message) => (
      formatThreadMessage(message, messageState.currentAccount.id)
    )) || [];
    const lastMessage = messages[messages.length - 1];
    const unread = Boolean(thread?.messages.some((message) => (
      message.senderId === contact.id && !message.readBy.includes(messageState.currentAccount.id)
    )));

    return {
      id: threadId,
      accountId: contact.id,
      name: contact.name,
      email: contact.email,
      initials: getInitials(contact.name),
      avatarClass: contactAvatarClasses[index % contactAvatarClasses.length],
      preview: lastMessage?.text || 'Inicie uma conversa',
      time: lastMessage?.time || '',
      unread,
      online: false,
      kind: 'person',
      messages,
    };
  });

  const conversations = directConversations;
  const activeChat = conversations.find((conversation) => conversation.id === activeChatId) || conversations[0];
  const visibleConversations = conversations.filter((conversation) => {
    const matchesUnread = !onlyUnread || conversation.unread;
    const searchText = `${conversation.name} ${conversation.email || ''} ${conversation.preview}`.toLowerCase();
    return matchesUnread && searchText.includes(search.trim().toLowerCase());
  });

  const selectConversation = async (conversation) => {
    setActiveChatId(conversation.id);
    setMobileChatOpen(true);
    setActionError('');
    if (conversation.kind === 'person' && messageState.currentAccount) {
      try {
        const credentials = getAccountPresenceCredentials(messageState.currentAccount.email);
        await markGlobalConversationRead(credentials, conversation.accountId);
        const globalState = await getGlobalMessageState(credentials);
        setMessageState(createGlobalMessagingData(
          globalState,
          listRegisteredAccounts(),
          messageState.currentAccount.email,
        ));
      } catch (readError) {
        setActionError(readError instanceof Error ? readError.message : 'Não foi possível marcar a conversa como lida.');
      }
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !activeChat) return;

    try {
      if (activeChat.kind === 'person' && messageState.currentAccount) {
        const credentials = getAccountPresenceCredentials(messageState.currentAccount.email);
        await sendGlobalDirectMessage(credentials, activeChat.accountId, text);
        const globalState = await getGlobalMessageState(credentials);
        setMessageState(createGlobalMessagingData(
          globalState,
          listRegisteredAccounts(),
          messageState.currentAccount.email,
        ));
        setActionError('');
      } else {
        throw new Error('Esta conversa não está disponível para sua conta.');
      }
      setDraft('');
    } catch (sendError) {
      setActionError(sendError instanceof Error ? sendError.message : 'Não foi possível enviar a mensagem.');
    }
  };

  return (
    <section className={`messages-page${mobileChatOpen ? ' chat-open' : ''}`} aria-label="Mensagens">
      <aside className="messages-sidebar">
        <div className="messages-sidebar-heading">
          <h1>Mensagens</h1>
          <span className="messages-count">{conversations.length}</span>
        </div>
        <label className="conversation-search">
          <Icon name="search" size={17} />
          <input
            type="search"
            placeholder="Procurar"
            aria-label="Procurar conversas ou usuários"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {messageState.error && <p className="messages-feedback" role="alert">{messageState.error}</p>}

        <div className="conversation-list">
          {visibleConversations.map((conversation) => (
            <button
              className={`conversation-row${conversation.id === activeChat?.id ? ' active' : ''}`}
              key={conversation.id}
              type="button"
              onClick={() => selectConversation(conversation)}
            >
              <Avatar conversation={conversation} />
              <span className="conversation-copy">
                <span className="conversation-title">
                  <strong>{conversation.name}</strong>
                  <time>{conversation.time}</time>
                </span>
                <span className="conversation-preview">{conversation.preview}</span>
              </span>
              {conversation.unread && <span className="unread-dot" aria-label="Não lida" />}
            </button>
          ))}
          {visibleConversations.length === 0 && (
            <p className="conversation-empty">
              {messageState.contacts.length === 0
                ? 'Você ainda não tem conversas. Adicione amigos na página Amigos para começar.'
                : 'Nenhuma conversa encontrada.'}
            </p>
          )}
        </div>

        <label className="unread-filter">
          <input
            type="checkbox"
            checked={onlyUnread}
            onChange={(event) => setOnlyUnread(event.target.checked)}
          />
          <span>Apenas não lidas</span>
        </label>
      </aside>

      <div className="conversation-panel">
        {activeChat ? (
          <>
            <header className="conversation-header">
              <button
                className="mobile-chat-back"
                type="button"
                aria-label="Voltar para conversas"
                onClick={() => setMobileChatOpen(false)}
              >
                <Icon name="chevronDown" size={18} />
              </button>
              <Avatar conversation={activeChat} />
              <div className="conversation-contact">
                <h2>{activeChat.name}</h2>
                <span>{activeChat.kind === 'channel' ? 'Canal da comunidade' : activeChat.email}</span>
              </div>
              <div className="conversation-actions" aria-hidden="true">
                <Icon name="phone" size={19} />
                <Icon name="more" size={19} />
              </div>
            </header>

            <div className="message-history" aria-live="polite">
              <div className="message-date">Conversa</div>
              {activeChat.messages.map((message) => (
                <div className={`chat-message${message.sender === 'me' ? ' own-message' : ''}`} key={message.id}>
                  {message.sender !== 'me' && <Avatar conversation={activeChat} small />}
                  <div className="chat-message-content">
                    <p className="message-bubble">{message.text}</p>
                    <time>{message.time}</time>
                  </div>
                </div>
              ))}
              {activeChat.messages.length === 0 && (
                <p className="conversation-empty">Envie uma mensagem para iniciar a conversa.</p>
              )}
            </div>

            {actionError && <p className="messages-feedback" role="alert">{actionError}</p>}
            <form className="message-composer" onSubmit={sendMessage}>
              <input
                aria-label="Mensagem"
                placeholder="Escreva uma mensagem..."
                value={draft}
                maxLength={2000}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="submit" disabled={!draft.trim() || Boolean(messageState.error)} aria-label="Enviar mensagem">
                Enviar
              </button>
            </form>
          </>
        ) : (
          <div className="conversation-placeholder">
            {messageState.contacts.length === 0
              ? 'Adicione amigos na página Amigos para iniciar uma conversa.'
              : 'Selecione uma conversa para começar.'}
          </div>
        )}
      </div>
    </section>
  );
}
