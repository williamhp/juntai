import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAccountPresenceCredentials, listRegisteredAccounts } from './auth';
import {
  getGlobalFriendState,
  getGlobalSuggestedAccounts,
  respondToGlobalFriendRequest,
  sendGlobalFriendRequest,
} from './accountApi';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { useFavorites } from './favoriteStorage';
import { readFriendState } from './friendStorage';

const avatarColors = ['rose', 'green', 'blue', 'violet', 'orange'];
const emptyFriendState = { friendships: [], requests: [] };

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
    const storedCurrentAccount = accounts.find((account) => (
      account.id === user?.id || account.email.toLowerCase() === user?.email?.toLowerCase()
    ));
    const legacyDataOwner = localStorage.getItem('juntai:legacy-data-owner');
    const currentAccount = storedCurrentAccount
      && accounts.length === 1
      && legacyDataOwner
      && legacyDataOwner !== storedCurrentAccount.id
      ? {
        ...storedCurrentAccount,
        legacyIds: [...new Set([...(storedCurrentAccount.legacyIds || []), legacyDataOwner])],
      }
      : storedCurrentAccount;
    const localFriendState = readFriendState();
    const legacyFriendships = localFriendState.friendships;
    const legacyRequests = localFriendState.requests;
    if (!currentAccount) {
      return {
        accounts: [],
        currentAccount: null,
        accountId: null,
        legacyFriendships,
        legacyRequests,
        friendState: emptyFriendState,
        error: 'Não foi possível identificar sua conta para carregar seus amigos.',
      };
    }

    return {
      accounts,
      currentAccount,
      accountId: null,
      legacyFriendships,
      legacyRequests,
      friendState: emptyFriendState,
      error: '',
    };
  } catch (loadError) {
    return {
      accounts: [],
      currentAccount: null,
      accountId: null,
      legacyFriendships: [],
      legacyRequests: [],
      friendState: emptyFriendState,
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
  const migratedLegacyRequestIds = useRef(new Set());
  const [pageState, setPageState] = useState(() => readFriendsPageState(user));
  const [globalAccounts, setGlobalAccounts] = useState([]);
  const [globalAccountsError, setGlobalAccountsError] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { favorites, error: favoriteError, toggleFavorite } = useFavorites();
  const {
    accounts,
    currentAccount,
    friendState,
    legacyFriendships,
    legacyRequests,
  } = pageState;

  const currentAccountId = pageState.accountId || currentAccount?.id;
  const currentAccountIds = useMemo(() => new Set([
    currentAccount?.id,
    ...(currentAccount?.legacyIds || []),
  ].filter(Boolean)), [currentAccount?.id, currentAccount?.legacyIds]);

  useEffect(() => {
    if (!currentAccount?.email) return undefined;
    let isActive = true;
    const refreshFriendState = async () => {
      try {
        const credentials = getAccountPresenceCredentials(currentAccount.email);
        const globalState = await getGlobalFriendState(credentials);
        if (!isActive) return;
        setPageState((previous) => ({
          ...previous,
          accountId: globalState.accountId,
          friendState: {
            friendships: globalState.friendships,
            requests: globalState.requests,
          },
          error: '',
        }));
      } catch (loadError) {
        if (!isActive) return;
        setPageState((previous) => ({
          ...previous,
          error: loadError instanceof Error
            ? loadError.message
            : 'Não foi possível carregar as solicitações de amizade.',
        }));
      }
    };

    refreshFriendState();
    const refreshTimer = window.setInterval(refreshFriendState, 30_000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [currentAccount?.email]);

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

  useEffect(() => {
    if (!currentAccount?.email || !currentAccount?.id || !globalAccounts.length) return undefined;
    const pendingLegacyRequests = legacyRequests.filter((request) => (
      request.status === 'pending'
      && currentAccountIds.has(request.fromId)
      && /^\d+$/.test(request.toId)
      && globalAccounts.some((account) => account.id === request.toId)
      && !migratedLegacyRequestIds.current.has(request.id)
    ));
    if (!pendingLegacyRequests.length) return undefined;

    let isActive = true;
    const migrateLegacyRequests = async () => {
      try {
        const credentials = getAccountPresenceCredentials(currentAccount.email);
        for (const request of pendingLegacyRequests) {
          if (migratedLegacyRequestIds.current.has(request.id)) continue;
          migratedLegacyRequestIds.current.add(request.id);
          try {
            await sendGlobalFriendRequest(credentials, request.toId);
          } catch (requestError) {
            migratedLegacyRequestIds.current.delete(request.id);
            throw requestError;
          }
        }
        const globalState = await getGlobalFriendState(credentials);
        if (!isActive) return;
        setPageState((previous) => ({
          ...previous,
          accountId: globalState.accountId,
          friendState: {
            friendships: globalState.friendships,
            requests: globalState.requests,
          },
          error: '',
        }));
      } catch (migrationError) {
        if (isActive) {
          setPageState((previous) => ({
            ...previous,
            error: migrationError instanceof Error
              ? migrationError.message
              : 'Não foi possível sincronizar a solicitação de amizade pendente.',
          }));
        }
      }
    };

    migrateLegacyRequests();
    return () => {
      isActive = false;
    };
  }, [currentAccount?.email, currentAccount?.id, currentAccountIds, globalAccounts, legacyRequests]);

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  if (currentAccount && pageState.accountId) {
    accountById.set(pageState.accountId, { ...currentAccount, id: pageState.accountId });
  }
  const allAccountsById = new Map(accountById);
  globalAccounts.forEach((account) => {
    const mergedAccount = { ...allAccountsById.get(account.id), ...account };
    allAccountsById.set(account.id, mergedAccount);
    accountById.set(account.id, mergedAccount);
  });
  const allAccounts = [...allAccountsById.values()];
  const friendIds = new Set([
    ...legacyFriendships
      .filter((friendship) => friendship.members.some((memberId) => currentAccountIds.has(memberId)))
      .map((friendship) => friendship.members.find((memberId) => !currentAccountIds.has(memberId))),
    ...(
    friendState.friendships
      .filter((friendship) => friendship.members.includes(currentAccountId))
      .map((friendship) => friendship.members.find((memberId) => memberId !== currentAccountId))
    ),
  ]);
  const relevantRequests = friendState.requests.filter((request) => (
    request.status === 'pending'
    && (request.fromId === currentAccountId || request.toId === currentAccountId)
  ));
  const friends = [...friendIds]
    .map((id) => accountById.get(id))
    .filter(Boolean)
    .map((account, index) => getPerson(account, index));
  const incomingRequests = relevantRequests
    .filter((request) => request.toId === currentAccountId)
    .map((request, index) => {
      const account = accountById.get(request.fromId);
      return account ? { ...getPerson(account, index), requestId: request.id } : null;
    })
    .filter(Boolean);
  const outgoingRequestIds = new Set(relevantRequests
    .filter((request) => request.fromId === currentAccountId)
    .map((request) => request.toId));
  const suggestions = globalAccounts
    .map((account) => ({ ...accountById.get(account.id), ...account }))
    .filter((account) => (
      account.id !== currentAccountId
      && account.email?.toLowerCase() !== currentAccount?.email?.toLowerCase()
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

  const refreshFriends = async () => {
    if (!currentAccount?.email) return;
    const credentials = getAccountPresenceCredentials(currentAccount.email);
    const globalState = await getGlobalFriendState(credentials);
    setPageState((previous) => ({
      ...previous,
      accountId: globalState.accountId,
      friendState: {
        friendships: globalState.friendships,
        requests: globalState.requests,
      },
      error: '',
    }));
  };

  const sendRequest = async (person) => {
    if (!currentAccount?.email) return;
    setError('');
    setNotice('');
    try {
      const credentials = getAccountPresenceCredentials(currentAccount.email);
      const result = await sendGlobalFriendRequest(credentials, person.id);
      if (result.status === 'incoming') {
        await refreshFriends();
        setNotice(`${person.name} já enviou uma solicitação. Você pode confirmá-la nas solicitações recebidas.`);
        return;
      }
      if (result.status === 'friends') {
        await refreshFriends();
        setNotice(`${person.name} já está na sua lista de amigos.`);
        return;
      }

      await refreshFriends();
      setNotice(`Solicitação enviada para ${person.name}.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Não foi possível enviar a solicitação.');
    }
  };

  const confirmRequest = async (person) => {
    if (!currentAccount?.email) return;
    setError('');
    setNotice('');
    try {
      const credentials = getAccountPresenceCredentials(currentAccount.email);
      await respondToGlobalFriendRequest(credentials, person.requestId, 'accept');
      await refreshFriends();
      setNotice(`Agora você e ${person.name} são amigos.`);
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Não foi possível confirmar a solicitação.');
    }
  };

  const declineRequest = async (person) => {
    if (!currentAccount?.email) return;
    setError('');
    setNotice('');
    try {
      const credentials = getAccountPresenceCredentials(currentAccount.email);
      await respondToGlobalFriendRequest(credentials, person.requestId, 'decline');
      await refreshFriends();
      setNotice(`Solicitação de ${person.name} recusada.`);
    } catch (declineError) {
      setError(declineError instanceof Error ? declineError.message : 'Não foi possível recusar a solicitação.');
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
