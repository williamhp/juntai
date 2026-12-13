import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  authenticateAccount,
  deleteAccount,
  getAccountPresenceCredentials,
  listRegisteredAccounts,
  updateAccountDetails,
  updateAccountPhoto,
} from './auth';
import { updateGlobalUserPresence } from './accountApi';
import { applyPreferences, readPreferences } from './preferences';
import { markAllNotificationsRead, markNotificationRead, useNotifications } from './notificationStorage';
import Feed from './Feed';
import { feedMusicPlayerToggleEvent } from './feedMusic';
import { feedMenuNavigationEvent, feedSections } from './feedNavigation';
import Icon from './Icon';
import Perfil from './Perfil';
import Mensagens from './Mensagens';
import Amigos from './Amigos';
import Comunidades from './Comunidades';
import Fotos from './Fotos';
import Videos from './Videos';
import Musicas from './Musicas';
import Servicos from './Servicos';
import Eventos from './Eventos';
import Favoritos from './Favoritos';
import Register from './Register';
import './index.css';

const navigation = [
  { label: 'Perfil', path: '/perfil', icon: 'profile' },
  { label: 'Feed', path: '/feed', icon: 'feed' },
  { label: 'Mensagens', path: '/mensagens', icon: 'message' },
  { label: 'Amigos', path: '/amigos', icon: 'users' },
  { label: 'Comunidades', path: '/comunidades', icon: 'community' },
  { label: 'Fotos', path: '/fotos', icon: 'image' },
  { label: 'Vídeos', path: '/videos', icon: 'video' },
  { label: 'Músicas', path: '/musicas', icon: 'music' },
];

const extraNavigation = [
  { label: 'Configurações', path: '/servicos', icon: 'grid' },
  { label: 'Eventos', path: '/eventos', icon: 'calendar' },
  { label: 'Favoritos', path: '/favoritos', icon: 'bookmark' },
];

function Avatar({ initials = 'W', className = '', photo }) {
  return (
    <span className={`avatar ${className}`.trim()} aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : initials}
    </span>
  );
}

function getUserInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase('pt-BR')
    : (words[0]?.[0] || 'U').toLocaleUpperCase('pt-BR');
}

function readSessionUser() {
  try {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) return null;
    const user = JSON.parse(storedUser);
    if (!user || typeof user.email !== 'string') return null;
    try {
      return listRegisteredAccounts().find((account) => (
        account.email.toLowerCase() === user.email.toLowerCase()
      )) || user;
    } catch {
      return user;
    }
  } catch {
    return null;
  }
}

const notificationIcon = {
  message: 'message',
  post: 'feed',
  community: 'community',
  friend: 'users',
  reaction: 'heart',
  system: 'sparkles',
  video: 'video',
  music: 'music',
};

function Header({ user, onLogout, isMobileMenuOpen, onToggleMobileMenu }) {
  const location = useLocation();
  const [search, setSearch] = useState('');
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notificationActionError, setNotificationActionError] = useState('');
  const accountMenuRef = useRef(null);
  const notificationMenuRef = useRef(null);
  const { notifications, unreadCount, error: notificationError } = useNotifications(user?.id, user?.email);

  useEffect(() => {
    if (!isAccountMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setIsAccountMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsAccountMenuOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isAccountMenuOpen]);

  useEffect(() => {
    if (!isNotificationsOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!notificationMenuRef.current?.contains(event.target)) setIsNotificationsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsNotificationsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isNotificationsOpen]);

  const handleMarkAllNotificationsRead = async () => {
    try {
      await markAllNotificationsRead(user?.id, user?.email);
      setNotificationActionError('');
    } catch (error) {
      setNotificationActionError(error instanceof Error ? error.message : 'Não foi possível marcar as notificações como lidas.');
    }
  };

  const handleOpenNotification = async (notification) => {
    try {
      await markNotificationRead(notification.id, user?.id, user?.email);
      setNotificationActionError('');
      setIsNotificationsOpen(false);
    } catch (error) {
      setNotificationActionError(error instanceof Error ? error.message : 'Não foi possível atualizar a notificação.');
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button
          className="icon-button mobile-menu-toggle"
          type="button"
          aria-label={isMobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
          aria-controls="primary-navigation"
          aria-expanded={isMobileMenuOpen}
          onClick={onToggleMobileMenu}
        >
          <Icon name={isMobileMenuOpen ? 'close' : 'menu'} size={21} />
        </button>
        <Link className="brand" to="/feed" aria-label="Juntai, início">
          <span className="brand-mark">j</span>
          <span className="brand-name">juntai</span>
        </Link>
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Pesquisar"
            aria-label="Pesquisar"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="topbar-actions">
          <div className="notification-menu-container" ref={notificationMenuRef}>
            <button
              className={`icon-button notification-button${isNotificationsOpen ? ' open' : ''}`}
              type="button"
              aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ''}`}
              aria-haspopup="dialog"
              aria-expanded={isNotificationsOpen}
              onClick={() => {
                setIsNotificationsOpen((isOpen) => !isOpen);
                setIsAccountMenuOpen(false);
                setNotificationActionError('');
              }}
            >
              <Icon name="bell" size={20} />
              {unreadCount > 0 && <span className="notification-dot">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            {isNotificationsOpen && (
              <section className="notifications-dropdown" role="dialog" aria-label="Notificações">
                <header className="notifications-heading">
                  <div>
                    <h2>Notificações</h2>
                    <span>{unreadCount ? `${unreadCount} não lidas` : 'Tudo em dia'}</span>
                  </div>
                  {unreadCount > 0 && (
                    <button type="button" onClick={handleMarkAllNotificationsRead}>Marcar todas como lidas</button>
                  )}
                </header>
                {(notificationError || notificationActionError) && (
                  <p className="notifications-error" role="alert">{notificationActionError || notificationError}</p>
                )}
                {notifications.length ? (
                  <ul className="notifications-list">
                    {notifications.map((notification) => (
                      <li key={notification.id}>
                        <Link
                          className={`notification-item${notification.readAt ? '' : ' unread'}`}
                          to={notification.path}
                          onClick={() => handleOpenNotification(notification)}
                        >
                          <span className={`notification-icon notification-icon-${notification.type}`}>
                            <Icon name={notificationIcon[notification.type] || 'bell'} size={17} />
                          </span>
                          <span className="notification-copy">
                            <strong>{notification.title}</strong>
                            <span>{notification.message}</span>
                            <time>{notification.time}</time>
                          </span>
                          {!notification.readAt && <span className="notification-unread-dot" aria-label="Não lida" />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="notifications-empty">
                    <Icon name="bell" size={21} />
                    <p>Você ainda não tem notificações.</p>
                    <span>Mensagens e novas publicações aparecerão aqui.</span>
                  </div>
                )}
              </section>
            )}
          </div>
          {location.pathname === '/feed' ? (
            <button
              className="icon-button feed-music-trigger"
              type="button"
              aria-label="Abrir player de música"
              aria-haspopup="dialog"
              title="Ouvir músicas"
              onClick={() => window.dispatchEvent(new Event(feedMusicPlayerToggleEvent))}
            >
              <Icon name="music" size={20} />
            </button>
          ) : (
            <Link className="icon-button" to="/musicas" aria-label="Ouvir músicas" title="Ouvir músicas">
              <Icon name="music" size={20} />
            </Link>
          )}
          <div className="account-menu-container" ref={accountMenuRef}>
            <button
              className={`profile-button${isAccountMenuOpen ? ' open' : ''}`}
              type="button"
              aria-label={`Menu da conta de ${user?.name || 'usuário'}`}
              aria-haspopup="menu"
              aria-expanded={isAccountMenuOpen}
              onClick={() => setIsAccountMenuOpen((isOpen) => !isOpen)}
            >
              <Avatar initials={getUserInitials(user?.name)} photo={user?.profilePhoto} />
              <Icon className="profile-chevron" name="chevronDown" size={14} />
            </button>
            {isAccountMenuOpen && (
              <section className="account-dropdown" role="menu" aria-label="Menu da conta">
                <div className="account-dropdown-profile">
                  <Avatar initials={getUserInitials(user?.name)} className="account-dropdown-avatar" photo={user?.profilePhoto} />
                  <strong>{user?.name || 'Usuário Juntai'}</strong>
                  <span>{user?.email || 'E-mail não disponível'}</span>
                  {user?.ra && <small>RA {user.ra}</small>}
                </div>
                <div className="account-dropdown-links">
                  <Link
                    className="account-dropdown-link"
                    to="/servicos#conta"
                    role="menuitem"
                    onClick={() => setIsAccountMenuOpen(false)}
                  >
                    <Icon name="profile" size={17} /> Dados da conta
                  </Link>
                  <Link
                    className="account-dropdown-link"
                    to="/servicos"
                    role="menuitem"
                    onClick={() => setIsAccountMenuOpen(false)}
                  >
                    <Icon name="sliders" size={17} /> Configurações
                  </Link>
                </div>
                <button
                  className="account-dropdown-logout"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsAccountMenuOpen(false);
                    onLogout();
                  }}
                >
                  <Icon name="logout" size={17} /> Sair
                </button>
              </section>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function Sidebar({ onLogout, isMobileMenuOpen, onNavigate }) {
  const location = useLocation();
  const renderLink = (item) => (
    <li key={item.path}>
      <Link
        className={`nav-link ${location.pathname === item.path ? 'active' : ''}`}
        to={item.path}
        onClick={onNavigate}
      >
        <Icon name={item.icon} size={19} />
        <span>{item.label}</span>
        {item.badge && <span className="nav-badge">{item.badge}</span>}
      </Link>
    </li>
  );

  return (
    <aside
      className={`left-rail${isMobileMenuOpen ? ' mobile-open' : ''}`}
      aria-label="Navegação principal"
    >
      <nav id="primary-navigation">
        <ul className="nav-list">{navigation.map(renderLink)}</ul>
        <div className="nav-divider" />
        <ul className="nav-list">{extraNavigation.map(renderLink)}</ul>
      </nav>
      <button className="logout-button" type="button" onClick={() => {
        onNavigate();
        onLogout();
      }}>
        <Icon name="logout" size={18} /> Sair
      </button>
    </aside>
  );
}

function RightRail() {
  const location = useLocation();
  const selectedSection = new URLSearchParams(location.search).get('section') || 'publications';
  const isFeedPage = location.pathname === '/feed';

  return (
    <aside className="right-rail" aria-label="Atalhos e contatos">
      <section className="surface-card feed-menu">
        <div className="feed-menu-title">
          <span>Feed</span>
          <Link
            className="feed-menu-reset"
            to="/feed?section=publications"
            aria-label="Mostrar todas as publicações"
            title="Mostrar todas as publicações"
            onClick={() => window.dispatchEvent(new Event(feedMenuNavigationEvent))}
          >
            <Icon name="sliders" size={17} />
          </Link>
        </div>
        <nav className="feed-menu-list" aria-label="Categorias do feed">
          {feedSections.slice(0, 3).map((section) => (
            <Link
              className={`feed-menu-link${isFeedPage && selectedSection === section.id ? ' selected' : ''}`}
              to={`/feed?section=${section.id}`}
              key={section.id}
              aria-current={isFeedPage && selectedSection === section.id ? 'page' : undefined}
              onClick={() => window.dispatchEvent(new Event(feedMenuNavigationEvent))}
            >
              {section.label}
            </Link>
          ))}
          <div className="feed-menu-separator" />
          {feedSections.slice(3).map((section) => (
            <Link
              className={`feed-menu-link${isFeedPage && selectedSection === section.id ? ' selected' : ''}`}
              to={`/feed?section=${section.id}`}
              key={section.id}
              aria-current={isFeedPage && selectedSection === section.id ? 'page' : undefined}
              onClick={() => window.dispatchEvent(new Event(feedMenuNavigationEvent))}
            >
              {section.label}
            </Link>
          ))}
        </nav>
      </section>
    </aside>
  );
}

function Placeholder({ title }) {
  return (
    <section className="surface-card section-placeholder">
      <h1>{title}</h1>
      <p>Este espaço está sendo preparado. Enquanto isso, você pode acompanhar as novidades no feed.</p>
    </section>
  );
}

function Layout({ user, onLogout, onUpdateProfilePhoto }) {
  const location = useLocation();
  const [mobileMenuState, setMobileMenuState] = useState({ isOpen: false, pathname: location.pathname });
  const isMobileMenuOpen = mobileMenuState.isOpen && mobileMenuState.pathname === location.pathname;
  const isNetworkPage = ['/amigos', '/comunidades'].includes(location.pathname);
  const isSettingsPage = location.pathname === '/servicos';
  useEffect(() => {
    let isActive = true;
    const sendHeartbeat = async () => {
      try {
        const credentials = getAccountPresenceCredentials(user?.email);
        await updateGlobalUserPresence(credentials);
      } catch (presenceError) {
        if (isActive) {
          const message = presenceError instanceof Error ? presenceError.message : String(presenceError);
          console.error('Não foi possível atualizar a presença online:', message);
        }
      }
    };

    sendHeartbeat();
    const heartbeatInterval = window.setInterval(sendHeartbeat, 30_000);
    return () => {
      isActive = false;
      window.clearInterval(heartbeatInterval);
    };
  }, [user?.email]);

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    onLogout();
  };
  const deleteCurrentAccount = () => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) throw new Error('Não foi possível identificar a conta atual.');

    let currentUser;
    try {
      currentUser = JSON.parse(storedUser);
    } catch {
      throw new Error('Os dados da sessão estão inválidos. Saia e entre novamente.');
    }

    if (!currentUser || typeof currentUser.email !== 'string') {
      throw new Error('Não foi possível identificar a conta atual.');
    }

    deleteAccount(currentUser.email);
    logout();
  };

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuState({ isOpen: false, pathname: location.pathname });
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isMobileMenuOpen, location.pathname]);

  return (
    <>
      <Header
        user={user}
        onLogout={logout}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuState({
          isOpen: !isMobileMenuOpen,
          pathname: location.pathname,
        })}
      />
      <div className={`app-shell${location.pathname === '/mensagens' ? ' app-shell-messages' : ''}${isNetworkPage ? ' app-shell-network' : ''}${isSettingsPage ? ' app-shell-settings' : ''}`}>
        {isMobileMenuOpen && (
          <button
            className="mobile-menu-backdrop"
            type="button"
            aria-label="Fechar menu de navegação"
            onClick={() => setMobileMenuState({ isOpen: false, pathname: location.pathname })}
          />
        )}
        <Sidebar
          onLogout={logout}
          isMobileMenuOpen={isMobileMenuOpen}
          onNavigate={() => setMobileMenuState({ isOpen: false, pathname: location.pathname })}
        />
        <main className="page-main">
          <Routes>
            <Route path="/perfil" element={<Perfil
              user={user}
              onUpdatePhoto={onUpdateProfilePhoto}
              onUpdateUser={(details) => {
                const updatedUser = updateAccountDetails(user?.email, details);
                localStorage.setItem('user', JSON.stringify(updatedUser));
                setUser(updatedUser);
                return updatedUser;
              }}
            />} />
            <Route path="/feed" element={<Feed user={user} />} />
            <Route path="/mensagens" element={<Mensagens user={user} />} />
            <Route path="/amigos" element={<Amigos user={user} />} />
            <Route path="/comunidades" element={<Comunidades user={user} />} />
            <Route path="/fotos" element={<Fotos />} />
            <Route path="/videos" element={<Videos user={user} />} />
            <Route path="/video" element={<Navigate to="/videos" replace />} />
            <Route path="/musicas" element={<Musicas user={user} />} />
            <Route path="/servicos" element={<Servicos user={user} onDeleteAccount={deleteCurrentAccount} />} />
            <Route path="/eventos" element={<Eventos />} />
            <Route path="/favoritos" element={<Favoritos />} />
            {navigation.filter((item) => !['/perfil', '/feed', '/mensagens', '/amigos', '/comunidades', '/fotos', '/videos', '/musicas'].includes(item.path)).map((item) => (
              <Route key={item.path} path={item.path} element={<Placeholder title={item.label} />} />
            ))}
            {extraNavigation.filter((item) => !['/servicos', '/eventos', '/favoritos'].includes(item.path)).map((item) => (
              <Route key={item.path} path={item.path} element={<Placeholder title={item.label} />} />
            ))}
            <Route path="*" element={<Navigate to="/feed" replace />} />
          </Routes>
        </main>
        <RightRail />
      </div>
      <footer className="app-footer">
        © {new Date().getFullYear()} Juntai. Todos os direitos reservados.
      </footer>
    </>
  );
}

function Login({ onLogin }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await onLogin(identifier, password);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Não foi possível entrar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleLogin}>
        <Link className="brand login-brand" to="/"><span className="brand-mark">j</span><span>juntai</span></Link>
        <h1>Que bom ter você aqui</h1>
        <p className="login-subtitle">Entre para ver o que está acontecendo.</p>
        {error && <p className="auth-feedback" role="alert">{error}</p>}
        <label className="login-field">E-mail ou Número de RA
          <input
            type="text"
            placeholder="voce@email.com ou seu RA"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
          />
        </label>
        <label className="login-field">Senha
          <input type="password" placeholder="Sua senha" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <button className="primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Entrando...' : 'Entrar'}
        </button>
        <p className="login-switch">Ainda não tem uma conta? <Link to="/cadastro">Criar uma conta</Link></p>
      </form>
    </main>
  );
}

export default function App() {
  const [appearance, setAppearance] = useState(() => readPreferences(readSessionUser()?.id).preferences);
  const [isAuthenticated, setIsAuthenticated] = useState(() => localStorage.getItem('token') !== null);
  const [user, setUser] = useState(readSessionUser);

  useLayoutEffect(() => {
    applyPreferences(appearance);
  }, [appearance]);

  const handleLogin = async (identifier, password) => {
    const user = await authenticateAccount(identifier, password);
    if (!user) throw new Error('E-mail/RA ou senha inválidos.');

    localStorage.setItem('token', 'local-session');
    localStorage.setItem('user', JSON.stringify(user));
    setAppearance(readPreferences(user.id).preferences);
    setUser(user);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    setUser(null);
    setIsAuthenticated(false);
  };

  const handleUpdateProfilePhoto = (profilePhoto) => {
    const updatedUser = updateAccountPhoto(user?.id || user?.email, profilePhoto);
    setUser(updatedUser);
    return updatedUser;
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={isAuthenticated ? <Navigate to="/feed" replace /> : <Login onLogin={handleLogin} />} />
        <Route path="/cadastro" element={isAuthenticated ? <Navigate to="/feed" replace /> : <Register />} />
        <Route path="/*" element={isAuthenticated ? (
          <Layout user={user} onLogout={handleLogout} onUpdateProfilePhoto={handleUpdateProfilePhoto} />
        ) : <Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
