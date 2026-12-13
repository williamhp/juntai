import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { listRegisteredAccounts } from './auth';
import { getGlobalSuggestedAccounts } from './accountApi';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { useFavorites } from './favoriteStorage';
import {
  acceptFriendRequest,
  declineFriendRequest,
  readFriendState,
  sendFriendRequest,
  subscribeToFriendState,
} from './friendStorage';
import { createNotifications } from './notificationStorage';

const avatarColors = ['rose', 'green', 'blue', 'violet', 'orange'];

function getInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase('pt-BR')
    : (words[0]?.[0] || 'U').toLocaleUpperCase('pt-BR');
}

function getPerson(account, index) {
  return {
    ...account,
    initials: getInitials(account.name),
    color: avatarColors[index % avatarColors.length],
    detail: account.online ? 'Online agora' : 'Usuário cadastrado no Juntai',
  };
}

function readFriendsPageState(user) {
  try {
    const accounts = listRegisteredAccounts();
    const currentAccount = accounts.find((account) => (
      account.id === user?.id || account.email.toLowerCase() === user?.email?.toLowerCase()
    ));
    if (!currentAccount) {
      return {
        accounts: [],
        currentAccount: null,
        friendState: { friendships: [], requests: [] },
        error: 'Não foi possível identificar sua conta para carregar seus amigos.',
      };
    }

    return {
      accounts,
      currentAccount,
      friendState: readFriendState(),
      error: '',
    };
  } catch (loadError) {
    return {
      accounts: [],
      currentAccount: null,
      friendState: { friendships: [], requests: [] },
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar os amigos.',
    };
  }
}

function NetworkAvatar({ person }) {
  return (
    <span
      className={`network-avatar network-avatar-${person.color}`}
      role="img"
      aria-label={person.online ? 'Online agora' : 'Offline'}
      title={person.online ? 'Online agora' : 'Offline'}
    >
      {person.initials}
      <span className={`network-avatar-status${person.online ? ' online' : ' offline'}`} />
    </span>
  );
}

export default function Amigos({ user }) {
  const searchRef = useRef(null);
  const userId = user?.id;
  const userEmail = user?.email;
  const [pageState, setPageState] = useState(() => readFriendsPageState(user));
  const [globalAccounts, setGlobalAccounts] = useState([]);
  const [globalAccountsError, setGlobalAccountsError] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { favorites, error: favoriteError, toggleFavorite } = useFavorites();
  const { accounts, currentAccount, friendState } = pageState;

  useEffect(() => {
    const refresh = () => setPageState(readFriendsPageState({ id: userId, email: userEmail }));
    return subscribeToFriendState(refresh);
  }, [userId, userEmail]);

  useEffect(() => {
    if (!currentAccount?.id) return undefined;
    let isActive = true;
    const refreshGlobalAccounts = async () => {
      try {
        const suggestions = await getGlobalSuggestedAccounts(currentAccount.email);
        if (!isActive) return;
        setGlobalAccounts(suggestions);
        setGlobalAccountsError('');
      } catch (loadError) {
        if (!isActive) return;
        setGlobalAccountsError(loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar sugestões globais de amizade.');
      }
    };

    refreshGlobalAccounts();
    const refreshTimer = window.setInterval(refreshGlobalAccounts, 30_000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [currentAccount?.email, currentAccount?.id]);

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const allAccountsById = new Map(accountById);
  globalAccounts.forEach((account) => {
    const mergedAccount = { ...allAccountsById.get(account.id), ...account };
    allAccountsById.set(account.id, mergedAccount);
    accountById.set(account.id, mergedAccount);
  });
  const allAccounts = [...allAccountsById.values()];
  const friendIds = new Set(
    friendState.friendships
      .filter((friendship) => friendship.members.includes(currentAccount?.id))
      .map((friendship) => friendship.members.find((memberId) => memberId !== currentAccount?.id)),
  );
  const relevantRequests = friendState.requests.filter((request) => (
    request.status === 'pending'
    && (request.fromId === currentAccount?.id || request.toId === currentAccount?.id)
  ));
  const friends = [...friendIds]
    .map((id) => accountById.get(id))
    .filter(Boolean)
    .map((account, index) => getPerson(account, index));
  const incomingRequests = relevantRequests
    .filter((request) => request.toId === currentAccount?.id)
    .map((request, index) => {
      const account = accountById.get(request.fromId);
      return account ? { ...getPerson(account, index), requestId: request.id } : null;
    })
    .filter(Boolean);
  const outgoingRequestIds = new Set(relevantRequests
    .filter((request) => request.fromId === currentAccount?.id)
    .map((request) => request.toId));
  const suggestions = allAccounts
    .filter((account) => (
      account.id !== currentAccount?.id
      && !friendIds.has(account.id)
    ))
    .map((account, index) => getPerson(account, index));

  const query = search.trim().toLocaleLowerCase('pt-BR');
  const filteredFriends = friends.filter((friend) => (
    `${friend.name} ${friend.email}`.toLocaleLowerCase('pt-BR').includes(query)
  ));
  const filteredSuggestions = suggestions.filter((person) => (
    `${person.name} ${person.email || ''}`.toLocaleLowerCase('pt-BR').includes(query)
  ));

  const refreshFriends = () => setPageState(readFriendsPageState(user));

  const sendRequest = (person) => {
    if (!currentAccount) return;
    setError('');
    setNotice('');
    try {
      const result = sendFriendRequest(currentAccount.id, person.id);
      if (result.status === 'incoming') {
        setNotice(`${person.name} já enviou uma solicitação. Você pode confirmá-la nas solicitações recebidas.`);
        return;
      }
      if (result.status === 'friends') {
        refreshFriends();
        setNotice(`${person.name} já está na sua lista de amigos.`);
        return;
      }

      try {
        createNotifications({
          recipientIds: [person.id],
          actorId: currentAccount.id,
          actorName: currentAccount.name,
          type: 'friend',
          title: 'Nova solicitação de amizade',
          message: `${currentAccount.name} quer adicionar você como amigo.`,
          path: '/amigos',
        });
      } catch (notificationError) {
        setError(`Solicitação enviada, mas não foi possível notificar ${person.name}: ${notificationError instanceof Error ? notificationError.message : 'erro desconhecido.'}`);
        refreshFriends();
        return;
      }

      refreshFriends();
      setNotice(`Solicitação enviada para ${person.name}.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Não foi possível enviar a solicitação.');
    }
  };

  const confirmRequest = (person) => {
    if (!currentAccount) return;
    setError('');
    setNotice('');
    try {
      acceptFriendRequest(person.requestId, currentAccount.id);
      try {
        createNotifications({
          recipientIds: [person.id],
          actorId: currentAccount.id,
          actorName: currentAccount.name,
          type: 'friend',
          title: 'Solicitação aceita',
          message: `${currentAccount.name} aceitou sua solicitação de amizade.`,
          path: '/amigos',
        });
      } catch (notificationError) {
        setError(`Amizade confirmada, mas não foi possível notificar ${person.name}: ${notificationError instanceof Error ? notificationError.message : 'erro desconhecido.'}`);
        refreshFriends();
        return;
      }
      refreshFriends();
      setNotice(`Agora você e ${person.name} são amigos.`);
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Não foi possível confirmar a solicitação.');
      refreshFriends();
    }
  };

  const declineRequest = (person) => {
    if (!currentAccount) return;
    setError('');
    setNotice('');
    try {
      declineFriendRequest(person.requestId, currentAccount.id);
      refreshFriends();
      setNotice(`Solicitação de ${person.name} recusada.`);
    } catch (declineError) {
      setError(declineError instanceof Error ? declineError.message : 'Não foi possível recusar a solicitação.');
      refreshFriends();
    }
  };

  return (
    <section className="network-page">
      <header className="network-page-heading">
        <div>
          <h1><Icon name="users" size={22} /> Amigos <span className="network-count">{friends.length}</span></h1>
          <p>Encontre pessoas e mantenha contato com seus amigos.</p>
        </div>
        <button
          className="network-primary-button"
          type="button"
          onClick={() => searchRef.current?.focus()}
        >
          <Icon name="plus" size={17} /> Encontrar amigos
        </button>
      </header>

      {(pageState.error || error || favoriteError || globalAccountsError) && (
        <p className="network-feedback error" role="alert">{pageState.error || error || favoriteError || globalAccountsError}</p>
      )}
      {notice && <p className="network-feedback success" role="status">{notice}</p>}

      <div className="network-layout">
        <div className="network-main-column">
          <section className="network-panel" id="lista-amigos" aria-labelledby="friends-list-title">
            <div className="network-panel-heading with-search">
              <div>
                <h2 id="friends-list-title">Meus amigos <span>{friends.length}</span></h2>
                <p>Veja quem faz parte da sua rede.</p>
              </div>
              <label className="network-search">
                <Icon name="search" size={16} />
                <input
                  ref={searchRef}
                  type="search"
                  placeholder="Buscar amigos"
                  aria-label="Buscar amigos"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>

            {filteredFriends.length ? (
              <div className="friend-list-grid">
                {filteredFriends.map((friend) => (
                  <article className="friend-list-card" key={friend.id}>
                    <NetworkAvatar person={friend} />
                    <div className="network-person-copy">
                      <strong>{friend.name}</strong>
                      <span>{friend.detail}</span>
                    </div>
                    <FavoriteToggle
                      item={{ type: 'friend', id: friend.id, title: friend.name, subtitle: friend.detail }}
                      favorites={favorites}
                      onToggle={toggleFavorite}
                    />
                    <Link
                      className="friend-message-link"
                      to="/mensagens"
                      aria-label={`Enviar mensagem para ${friend.name}`}
                    >
                      <Icon name="message" size={16} />
                      Mensagem
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <p className="network-empty-state">
                {friends.length === 0
                  ? 'Você ainda não adicionou amigos. Envie uma solicitação para alguém cadastrado.'
                  : 'Nenhum amigo encontrado com essa busca.'}
              </p>
            )}
          </section>

          <section className="network-panel" aria-labelledby="friend-suggestions-title">
            <div className="network-panel-heading">
              <div>
                <h2 id="friend-suggestions-title">Pessoas que talvez conheça</h2>
                <p>Contas cadastradas no Juntai que você ainda não adicionou.</p>
              </div>
            </div>
            {filteredSuggestions.length ? (
              <div className="friend-suggestions-grid">
                {filteredSuggestions.map((person) => {
                  const requestSent = outgoingRequestIds.has(person.id);
                  return (
                    <article className="friend-suggestion-card" key={person.id}>
                      <NetworkAvatar person={person} />
                      <strong>{person.name}</strong>
                      <span>{person.detail}</span>
                      <button
                        className={`network-secondary-button${requestSent ? ' requested' : ''}`}
                        type="button"
                        disabled={requestSent}
                        onClick={() => sendRequest(person)}
                      >
                        {requestSent ? 'Solicitação enviada' : 'Adicionar amigo'}
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="network-empty-state">
                {allAccounts.length <= 1
                  ? 'Nenhum outro usuário cadastrado foi encontrado.'
                  : 'Não há novas sugestões. Você já enviou solicitações ou adicionou os outros usuários.'}
              </p>
            )}
          </section>
        </div>

        <aside className="network-side-column" aria-label="Atalhos e solicitações">
          <section className="network-panel network-shortcuts">
            <h2>Amigos</h2>
            <Link className="network-side-link selected" to="/amigos">
              Todos os amigos <span>{friends.length}</span>
            </Link>
            <Link className="network-side-link" to="/mensagens">Mensagens</Link>
          </section>

          <section className="network-panel">
            <div className="network-panel-heading compact">
              <div>
                <h2>Solicitações</h2>
                <p>{incomingRequests.length ? `${incomingRequests.length} aguardando resposta` : 'Tudo em dia'}</p>
              </div>
            </div>
            {incomingRequests.length ? incomingRequests.map((person) => (
              <article className="friend-request-card" key={person.requestId}>
                <NetworkAvatar person={person} />
                <div className="network-person-copy">
                  <strong>{person.name}</strong>
                  <span>{person.detail}</span>
                </div>
                <div className="friend-request-actions">
                  <button className="network-primary-button small" type="button" onClick={() => confirmRequest(person)}>
                    Confirmar
                  </button>
                  <button
                    className="friend-ignore-button"
                    type="button"
                    onClick={() => declineRequest(person)}
                  >
                    Recusar
                  </button>
                </div>
              </article>
            )) : (
              <p className="network-empty-state">Você não tem solicitações pendentes.</p>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
