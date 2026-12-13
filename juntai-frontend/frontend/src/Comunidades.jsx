import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { readAccountStorage, writeAccountStorage } from './accountStorage';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { useFavorites } from './favoriteStorage';
import {
  deleteCommunityMessage,
  readCommunityMessages,
  sendCommunityMessage,
  subscribeToCommunityMessages,
} from './communityMessagingStorage';

const popularCommunities = [
  { id: 'python', name: 'Python Brasil', category: 'Programação', members: '7,2 mil membros', initials: 'Py', color: 'blue' },
  { id: 'eventos', name: 'Eventos do Campus', category: 'Eventos', members: '2,4 mil membros', initials: 'EC', color: 'orange' },
  { id: 'cinema', name: 'Clube de Cinema', category: 'Cultura', members: '1,6 mil membros', initials: 'CC', color: 'violet' },
  { id: 'estagio', name: 'Vagas e Estágios', category: 'Educação', members: '5,1 mil membros', initials: 'VE', color: 'green' },
  { id: 'corrida', name: 'Corrida e Bem-estar', category: 'Esportes', members: '930 membros', initials: 'CB', color: 'rose' },
  { id: 'empreendedorismo', name: 'Empreendedorismo', category: 'Negócios', members: '3,8 mil membros', initials: 'EM', color: 'blue' },
];

const categoryOptions = ['Tecnologia', 'Educação', 'Eventos', 'Cultura', 'Arte', 'Esportes'];
const communitiesStorageKey = 'juntai:communities';

function isCommunityList(value) {
  return Array.isArray(value) && value.every((community) => (
    community
    && typeof community.id === 'string'
    && typeof community.name === 'string'
    && typeof community.category === 'string'
    && typeof community.members === 'string'
    && typeof community.initials === 'string'
    && typeof community.color === 'string'
  ));
}

function loadCommunities(user) {
  try {
    const storedCommunities = readAccountStorage(communitiesStorageKey, user?.id || user?.email);
    if (storedCommunities === null) return { communities: [], error: '' };
    const communities = JSON.parse(storedCommunities);
    if (!isCommunityList(communities)) throw new Error('A lista de comunidades salva está inválida.');
    return { communities, error: '' };
  } catch (loadError) {
    return {
      communities: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar suas comunidades.',
    };
  }
}

function CommunityAvatar({ community }) {
  return (
    <span className={`community-avatar community-avatar-${community.color}`} aria-hidden="true">
      {community.initials}
    </span>
  );
}

function getInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('pt-BR');
}

function CommunityMural({ community, user, onClose }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const accountId = user?.id || user?.email || '';

  useEffect(() => {
    const refreshMessages = () => {
      try {
        setMessages(readCommunityMessages(community.id));
        setError('');
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as mensagens.');
      }
    };
    refreshMessages();
    return subscribeToCommunityMessages(refreshMessages);
  }, [community.id]);

  const sendMessage = (event) => {
    event.preventDefault();
    try {
      sendCommunityMessage(community.id, accountId, user?.name || 'Você', draft);
      setDraft('');
      setError('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Não foi possível enviar a mensagem.');
    }
  };

  const removeMessage = (messageId) => {
    try {
      deleteCommunityMessage(community.id, messageId, accountId);
      setError('');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a mensagem.');
    }
  };

  return (
    <section className="network-panel community-mural-panel" aria-labelledby="community-mural-title">
      <header className="community-mural-header">
        <div>
          <h2 id="community-mural-title">Mural · {community.name}</h2>
          <p>Mensagens de todos os participantes · {messages.length} {messages.length === 1 ? 'mensagem' : 'mensagens'}</p>
        </div>
        <button type="button" aria-label="Fechar mural" onClick={onClose}>×</button>
      </header>

      <form className="community-mural-composer" onSubmit={sendMessage}>
        <label className="visually-hidden" htmlFor="community-message-draft">Mensagem para o mural</label>
        <textarea
          id="community-message-draft"
          placeholder="Compartilhe uma mensagem com o grupo..."
          value={draft}
          maxLength={2000}
          rows={2}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="network-primary-button" type="submit" disabled={!draft.trim() || !accountId}>
          Publicar no mural
        </button>
      </form>

      {error && <p className="network-feedback error community-mural-error" role="alert">{error}</p>}
      <div className="community-mural-posts" aria-live="polite">
        {messages.length ? messages.map((message) => {
          const isOwnMessage = message.senderId === accountId;
          return (
            <article className="community-mural-post" key={message.id}>
              <header className="community-mural-post-header">
                <div>
                  <strong>{isOwnMessage ? 'Você' : message.senderName}</strong>
                  <time dateTime={message.sentAt}>{message.time}</time>
                </div>
                {isOwnMessage && (
                  <button
                    className="community-message-delete"
                    type="button"
                    aria-label="Excluir sua mensagem"
                    onClick={() => removeMessage(message.id)}
                  >
                    <Icon name="trash" size={14} /> Excluir
                  </button>
                )}
              </header>
              <p>{message.text}</p>
            </article>
          );
        }) : (
          <p className="community-mural-empty">Ainda não há mensagens. Seja o primeiro a publicar!</p>
        )}
      </div>
    </section>
  );
}

export default function Comunidades({ user }) {
  const [initialState] = useState(() => loadCommunities(user));
  const [communities, setCommunities] = useState(initialState.communities);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [activeCommunity, setActiveCommunity] = useState(null);
  const muralRef = useRef(null);
  const [form, setForm] = useState({ name: '', category: categoryOptions[0] });
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const { favorites, error: favoriteError, toggleFavorite } = useFavorites();
  const activeCommunityId = activeCommunity?.id;

  const persistCommunities = (updatedCommunities) => {
    writeAccountStorage(communitiesStorageKey, JSON.stringify(updatedCommunities), user?.id || user?.email);
    setCommunities(updatedCommunities);
  };

  useEffect(() => {
    if (activeCommunityId) muralRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeCommunityId]);

  const createCommunity = (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError('Informe o nome da comunidade.');
      return;
    }

    const colors = ['blue', 'green', 'rose', 'orange', 'violet'];
    const newCommunity = {
      id: globalThis.crypto?.randomUUID?.() || `community-${Date.now()}`,
      name,
      category: form.category,
      members: '1 membro',
      initials: getInitials(name),
      color: colors[communities.length % colors.length],
    };

    try {
      persistCommunities([newCommunity, ...communities]);
      setForm({ name: '', category: categoryOptions[0] });
      setError('');
      setIsCreateOpen(false);
      setNotice(`"${name}" foi criada.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar a comunidade.');
      setNotice('');
    }
  };

  const toggleMembership = (community) => {
    const isMember = communities.some((item) => item.id === community.id);
    const updatedCommunities = isMember
      ? communities.filter((item) => item.id !== community.id)
      : [community, ...communities];
    try {
      persistCommunities(updatedCommunities);
      setError('');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível atualizar suas comunidades.');
    }
  };

  return (
    <section className="network-page">
      <header className="network-page-heading">
        <div>
          <h1><Icon name="community" size={22} /> Comunidades <span className="network-count">{communities.length}</span></h1>
          <p>Encontre grupos, compartilhe interesses e participe das conversas.</p>
        </div>
      </header>

      {notice && <p className="network-feedback success" role="status">{notice}</p>}
      {error && !isCreateOpen && <p className="network-feedback error" role="alert">{error}</p>}
      {favoriteError && <p className="network-feedback error" role="alert">{favoriteError}</p>}

      <div className="network-layout">
        <div className="network-main-column">
          <section className="network-panel community-list-panel" id="minhas-comunidades">
            <div className="network-panel-heading">
              <div>
                <h2>Minhas comunidades <span>{communities.length}</span></h2>
                <p>Grupos dos quais você participa.</p>
              </div>
            </div>
            {communities.length ? (
              <div className="community-list-grid">
                {communities.map((community) => (
                  <article className="community-list-item" key={community.id}>
                    <CommunityAvatar community={community} />
                    <div className="network-person-copy">
                      <strong>{community.name}</strong>
                      <span>{community.category}</span>
                    </div>
                    <button
                      className={`community-messages-button${activeCommunity?.id === community.id ? ' selected' : ''}`}
                      type="button"
                      aria-pressed={activeCommunity?.id === community.id}
                      onClick={() => setActiveCommunity(community)}
                    >
                      <Icon name="message" size={15} /> Mural
                    </button>
                    <FavoriteToggle
                      item={{ type: 'community', id: community.id, title: community.name, subtitle: community.category }}
                      favorites={favorites}
                      onToggle={toggleFavorite}
                    />
                  </article>
                ))}
              </div>
            ) : (
              <p className="network-empty-state">Você ainda não participa de comunidades. Explore as populares ao lado.</p>
            )}
          </section>

          {activeCommunity && (
            <div ref={muralRef} className="community-mural-anchor">
              <CommunityMural
                key={activeCommunity.id}
                community={activeCommunity}
                user={user}
                onClose={() => setActiveCommunity(null)}
              />
            </div>
          )}

          <section className="network-panel community-discovery-panel">
            <div className="network-panel-heading">
              <div>
                <h2>Para você</h2>
                <p>Comunidades populares que podem interessar.</p>
              </div>
              <a className="network-show-link" href="#comunidades-populares">Ver populares <span aria-hidden="true">›</span></a>
            </div>
            <div className="community-discovery-grid">
              {popularCommunities.slice(0, 4).map((community) => {
                const isMember = communities.some((item) => item.id === community.id);
                return (
                  <article className="community-discovery-card" key={community.id}>
                    <div className={`community-cover community-cover-${community.color}`}>
                      <CommunityAvatar community={community} />
                      <span>{community.category}</span>
                    </div>
                    <div className="community-discovery-info">
                      <strong>{community.name}</strong>
                      <span>{community.members}</span>
                      <div className="community-discovery-actions">
                        <button
                          className={`network-secondary-button${isMember ? ' requested' : ''}`}
                          type="button"
                          aria-pressed={isMember}
                          onClick={() => toggleMembership(community)}
                        >
                          {isMember ? 'Participando' : 'Participar'}
                        </button>
                        <FavoriteToggle
                          item={{ type: 'community', id: community.id, title: community.name, subtitle: community.category }}
                          favorites={favorites}
                          onToggle={toggleFavorite}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="network-side-column" aria-label="Navegação e comunidades populares">
          <section className="network-panel community-actions-panel">
            <button
              className="network-primary-button create-community-button"
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setIsCreateOpen(true);
              }}
            >
              <Icon name="plus" size={17} /> Criar comunidade
            </button>
            <nav className="community-side-menu" aria-label="Seções de comunidades">
              <a className="network-side-link selected" href="#minhas-comunidades">Principal</a>
              <Link className="network-side-link" to="/eventos">
                Eventos <Icon name="calendar" size={17} />
              </Link>
            </nav>
          </section>

          <section className="network-panel popular-community-panel" id="comunidades-populares">
            <div className="network-panel-heading compact">
              <div>
                <h2>Populares</h2>
                <p>Grupos em destaque</p>
              </div>
            </div>
            <div className="popular-community-list">
              {popularCommunities.map((community) => {
                const isMember = communities.some((item) => item.id === community.id);
                return (
                  <article className="popular-community-item" key={community.id}>
                    <CommunityAvatar community={community} />
                    <div className="network-person-copy">
                      <strong>{community.name}</strong>
                      <span>{community.members}</span>
                    </div>
                    <button
                      className={`community-join-icon${isMember ? ' joined' : ''}`}
                      type="button"
                      aria-label={isMember ? `Sair de ${community.name}` : `Participar de ${community.name}`}
                      aria-pressed={isMember}
                      onClick={() => toggleMembership(community)}
                    >
                      {isMember ? '✓' : <Icon name="plus" size={16} />}
                    </button>
                    <FavoriteToggle
                      item={{ type: 'community', id: community.id, title: community.name, subtitle: community.category }}
                      favorites={favorites}
                      onToggle={toggleFavorite}
                    />
                  </article>
                );
              })}
            </div>
          </section>
        </aside>
      </div>

      {isCreateOpen && (
        <div className="network-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setIsCreateOpen(false);
            setError('');
          }
        }}>
          <section className="network-modal" role="dialog" aria-modal="true" aria-labelledby="create-community-title">
            <header className="network-modal-header">
              <div>
                <h2 id="create-community-title">Criar comunidade</h2>
                <p>Reúna pessoas em torno de um interesse em comum.</p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => {
                  setIsCreateOpen(false);
                  setError('');
                }}
              >
                ×
              </button>
            </header>
            <form onSubmit={createCommunity}>
              <label className="network-form-field">
                Nome da comunidade
                <input
                  autoFocus
                  maxLength={70}
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Ex.: Fotografia no campus"
                  required
                />
              </label>
              <label className="network-form-field">
                Categoria
                <select
                  value={form.category}
                  onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                >
                  {categoryOptions.map((category) => <option key={category}>{category}</option>)}
                </select>
              </label>
              {error && <p className="network-feedback error" role="alert">{error}</p>}
              <div className="network-modal-actions">
                <button
                  className="network-cancel-button"
                  type="button"
                  onClick={() => {
                    setIsCreateOpen(false);
                    setError('');
                  }}
                >
                  Cancelar
                </button>
                <button className="network-primary-button" type="submit">Criar comunidade</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}