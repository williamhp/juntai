import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getAccountPresenceCredentials, listRegisteredAccounts } from './auth';
import { getAccountStorageKey, readAccountStorage } from './accountStorage';
import { readFriendState, subscribeToFriendState } from './friendStorage';
import { canViewPost } from './feedVisibility';
import { feedMenuNavigationEvent, isFeedSection, matchesFeedSection } from './feedNavigation';
import {
  feedMusicPlayerToggleEvent,
  getAdjacentMusicTrack,
  getFeedMusicTracks,
} from './feedMusic';
import { formatPublicationDate } from './feedDate';
import { deleteFeedMedia, getFeedMedia, saveFeedMedia } from './feedMediaStorage';
import Icon from './Icon';
import { getMusicFile } from './musicStorage';
import {
  createGlobalFeedPost,
  deleteGlobalFeedPost,
  getGlobalFeed,
  getGlobalFeedMedia,
  publishGlobalNotification,
  uploadGlobalFeedMedia,
} from './accountApi';

const postsStorageKey = 'juntai:feed-posts';
const communitiesStorageKey = 'juntai:communities';
const musicStorageKey = 'juntai:music-list';
const postsChangedEvent = 'juntai:feed-posts-changed';
const storyThemes = ['story-sunset', 'story-lilac', 'story-mint', 'story-gold'];
const moodOptions = [
  { emoji: '😊', label: 'Feliz' },
  { emoji: '🎉', label: 'Animado' },
  { emoji: '😌', label: 'Tranquilo' },
  { emoji: '🤔', label: 'Pensativo' },
  { emoji: '😴', label: 'Cansado' },
  { emoji: '🙏', label: 'Grato' },
];

const filters = [
  { id: 'all', label: 'Todos' },
  { id: 'friend', label: 'Amigos' },
  { id: 'community', label: 'Comunidades' },
];

function isPost(value) {
  return value
    && typeof value.id === 'string'
    && typeof value.author === 'string'
    && typeof value.initials === 'string'
    && typeof value.content === 'string'
    && (value.sourceType === 'friend' || value.sourceType === 'community')
    && typeof value.sourceName === 'string'
    && typeof value.ownerId === 'string'
    && Number.isInteger(value.likes)
    && Number.isInteger(value.comments)
    && (value.communityId === undefined || value.communityId === null || typeof value.communityId === 'string')
    && (value.mood === undefined || value.mood === null || (
      typeof value.mood.emoji === 'string' && typeof value.mood.label === 'string'
    ))
    && (value.attachments === undefined || (
      Array.isArray(value.attachments)
      && value.attachments.every((attachment) => (
        attachment
        && typeof attachment.id === 'string'
        && ['photo', 'video', 'music'].includes(attachment.type)
        && typeof attachment.name === 'string'
        && typeof attachment.mimeType === 'string'
      ))
    ));
}

function parsePosts(storedPosts) {
  const posts = JSON.parse(storedPosts);
  if (!Array.isArray(posts) || posts.some((post) => !isPost(post))) {
    throw new Error('A lista de publicações salva está inválida.');
  }
  return posts;
}

function readCommunityList(accountId) {
  const storedCommunities = readAccountStorage(communitiesStorageKey, accountId);
  if (storedCommunities === null) return [];

  const communities = JSON.parse(storedCommunities);
  if (!Array.isArray(communities) || communities.some((community) => (
    !community || typeof community.id !== 'string'
  ))) {
    throw new Error('A lista de comunidades salva está inválida.');
  }
  return communities;
}

function loadMusicLibraryTracks(accountId) {
  try {
    const storedSongs = readAccountStorage(musicStorageKey, accountId);
    if (storedSongs === null) return { tracks: [], error: '' };
    const songs = JSON.parse(storedSongs);
    if (!Array.isArray(songs) || songs.some((song) => (
      !song
      || typeof song.id !== 'string'
      || typeof song.title !== 'string'
      || typeof song.artist !== 'string'
      || typeof song.duration !== 'string'
      || (song.fileId !== null && typeof song.fileId !== 'string')
    ))) {
      throw new Error('A lista de músicas salva está inválida.');
    }

    return {
      tracks: songs.filter((song) => song.fileId).map((song) => ({
        id: `library:${song.fileId}`,
        mediaId: song.fileId,
        source: 'library',
        ownerId: accountId,
        title: song.title,
        artist: song.artist,
      })),
      error: '',
    };
  } catch (loadError) {
    return {
      tracks: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar sua biblioteca de músicas.',
    };
  }
}

function loadSavedPosts(user) {
  try {
    const accounts = listRegisteredAccounts();
    const accountId = user?.id || user?.email || 'local-user';
    const currentAccount = accounts.find((account) => (
      account.id === accountId || account.email.toLowerCase() === String(user?.email || '').toLowerCase()
    ));
    if (!currentAccount) throw new Error('Não foi possível identificar sua conta para carregar o Feed.');

    const legacyStoredPosts = localStorage.getItem(postsStorageKey);
    const legacyPosts = legacyStoredPosts === null ? [] : parsePosts(legacyStoredPosts);
    const communitiesByAccount = new Map(accounts.map((account) => (
      [account.id, readCommunityList(account.id)]
    )));
    const ownCommunityIds = new Set(
      (communitiesByAccount.get(currentAccount.id) || []).map((community) => community.id),
    );
    const friendshipState = readFriendState();
    const friendIds = new Set(friendshipState.friendships
      .filter((friendship) => friendship.members.includes(currentAccount.id))
      .map((friendship) => friendship.members.find((memberId) => memberId !== currentAccount.id)));

    const posts = accounts.flatMap((account) => {
      const scopedPosts = localStorage.getItem(getAccountStorageKey(postsStorageKey, account.id));
      const accountPosts = scopedPosts === null
        ? legacyPosts.filter((post) => (
          post.ownerId === account.id || post.ownerId.toLowerCase() === account.email.toLowerCase()
        ))
        : parsePosts(scopedPosts).filter((post) => (
          post.ownerId === account.id || post.ownerId.toLowerCase() === account.email.toLowerCase()
        ));
      const authorCommunityIds = new Set(
        (communitiesByAccount.get(account.id) || []).map((community) => community.id),
      );

      return accountPosts
        .filter((post) => canViewPost({
          post,
          authorId: account.id,
          currentAccountId: currentAccount.id,
          friendIds,
          currentCommunityIds: ownCommunityIds,
          authorCommunityIds,
        }))
        .map((post) => ({
          ...post,
          author: account.name,
          initials: getInitials(account.name),
          ownerId: account.id,
          avatarPhoto: account.profilePhoto,
        }));
    });
    posts.sort((first, second) => Date.parse(second.createdAt || '') - Date.parse(first.createdAt || ''));
    return {
      posts,
      accounts,
      communities: communitiesByAccount.get(currentAccount.id) || [],
      error: '',
    };
  } catch (loadError) {
    return {
      posts: [],
      accounts: [],
      communities: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar as publicações.',
    };
  }
}

function createPostId() {
  return globalThis.crypto?.randomUUID?.() || `post-${Date.now()}-${Math.random()}`;
}

function isValidMediaFile(file, type) {
  if (!file || file.size < 1 || file.size > 10 * 1024 * 1024) return false;
  return Boolean(getMediaMimeType(file, type));
}

function getMediaMimeType(file, type) {
  const allowedTypes = {
    photo: new Set(['image/avif', 'image/bmp', 'image/gif', 'image/jpeg', 'image/png', 'image/webp']),
    video: new Set(['video/mp4', 'video/webm', 'video/quicktime']),
    music: new Set([
      'audio/aac', 'audio/flac', 'audio/mp4', 'audio/mpeg', 'audio/ogg',
      'audio/opus', 'audio/wav', 'audio/webm', 'audio/x-wav',
    ]),
  };
  const mimeType = file.type.toLowerCase();
  if (allowedTypes[type].has(mimeType)) return mimeType;

  const extension = file.name.split('.').pop()?.toLowerCase();
  const fallbackTypes = {
    photo: { avif: 'image/avif', bmp: 'image/bmp', gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' },
    video: { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' },
    music: {
      aac: 'audio/aac',
      flac: 'audio/flac',
      m4a: 'audio/mp4',
      mp3: 'audio/mpeg',
      oga: 'audio/ogg',
      ogg: 'audio/ogg',
      opus: 'audio/opus',
      wav: 'audio/wav',
      webm: 'audio/webm',
    },
  };
  return fallbackTypes[type][extension] || '';
}

function getInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase('pt-BR')
    : (words[0]?.[0] || 'U').toLocaleUpperCase('pt-BR');
}

function Avatar({ initials, color = '', className = '', photo }) {
  return (
    <span className={`avatar ${color} ${className}`.trim()} aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : initials}
    </span>
  );
}

function ComposerMediaPreview({ file, type }) {
  const mediaRef = useRef(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    if (mediaRef.current) mediaRef.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (type === 'photo') return <img ref={mediaRef} alt={`Prévia de ${file.name}`} />;
  if (type === 'video') {
    return <video ref={mediaRef} controls preload="metadata">Seu navegador não consegue reproduzir este vídeo.</video>;
  }
  return <audio ref={mediaRef} controls preload="metadata">Seu navegador não consegue reproduzir este áudio.</audio>;
}

function PostAttachment({ attachment, ownerId, postId, credentials, onPlayTrack }) {
  const [media, setMedia] = useState({ url: '', error: '' });

  useEffect(() => {
    if (attachment.type === 'music') return undefined;
    let cancelled = false;
    let objectUrl = '';

    const loadMedia = attachment.remote
      ? Promise.resolve().then(() => getGlobalFeedMedia(
        credentials,
        ownerId,
        postId,
        attachment.id,
      ))
      : getFeedMedia(attachment.id, ownerId);
    loadMedia
      .then((blob) => {
        if (!blob) throw new Error('O arquivo deste anexo não foi encontrado.');
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setMedia({ url: objectUrl, error: '' });
      })
      .catch((mediaError) => {
        if (!cancelled) {
          setMedia({
            url: '',
            error: mediaError instanceof Error ? mediaError.message : 'Não foi possível carregar o anexo.',
          });
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, attachment.remote, attachment.type, credentials, ownerId, postId]);

  if (attachment.type === 'music') {
    return (
      <div className="post-music">
        <div><Icon name="music" size={18} /><span>{attachment.name}</span></div>
        <button className="post-music-play" type="button" onClick={onPlayTrack}>Tocar no player do Feed</button>
      </div>
    );
  }
  if (media.error) {
    return <p className="post-media-error" role="status">{media.error}</p>;
  }
  if (!media.url) return <p className="post-media-loading">Carregando anexo...</p>;

  return attachment.type === 'video'
    ? <video className="post-video" src={media.url} controls preload="metadata">Seu navegador não consegue reproduzir este vídeo.</video>
    : <img className="post-photo" src={media.url} alt={attachment.name} />;
}

function FeedMusicPlayer({ tracks, libraryError, controllerRef, userEmail }) {
  const [activeTrackId, setActiveTrackId] = useState(tracks[0]?.id || '');
  const [audioState, setAudioState] = useState({ trackId: '', url: '', error: '' });
  const [playerError, setPlayerError] = useState(libraryError);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('main');
  const [search, setSearch] = useState('');
  const audioRef = useRef(null);
  const panelRef = useRef(null);
  const pendingPlayRef = useRef(false);
  const activeTrack = tracks.find((track) => track.id === activeTrackId) || tracks[0] || null;
  const currentAudio = audioState.trackId === activeTrack?.id ? audioState : null;
  const tabTracks = activeTab === 'mine'
    ? tracks.filter((track) => track.source === 'library')
    : tracks;
  const visibleTracks = tabTracks.filter((track) => (
    `${track.title} ${track.artist}`.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR'))
  ));

  useEffect(() => {
    const togglePlayer = () => setIsOpen((open) => !open);
    window.addEventListener(feedMusicPlayerToggleEvent, togglePlayer);
    return () => window.removeEventListener(feedMusicPlayerToggleEvent, togglePlayer);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || panelRef.current?.contains(target) || target.closest('.feed-music-trigger')) return;
      setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!activeTrack) return undefined;
    let cancelled = false;
    let objectUrl = '';
    const loadAudio = activeTrack.source === 'library'
      ? getMusicFile(activeTrack.mediaId)
      : activeTrack.remote
        ? Promise.resolve().then(() => getGlobalFeedMedia(
          getAccountPresenceCredentials(userEmail),
          activeTrack.ownerId,
          activeTrack.postId,
          activeTrack.mediaId,
        ))
        : getFeedMedia(activeTrack.mediaId, activeTrack.ownerId);

    loadAudio
      .then((blob) => {
        if (!blob) throw new Error('O arquivo desta faixa não foi encontrado.');
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setAudioState({ trackId: activeTrack.id, url: objectUrl, error: '' });
      })
      .catch((loadError) => {
        pendingPlayRef.current = false;
        if (!cancelled) {
          setAudioState({
            trackId: activeTrack.id,
            url: '',
            error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar esta faixa.',
          });
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeTrack, userEmail]);

  useEffect(() => {
    if (!pendingPlayRef.current || !currentAudio?.url) return;
    pendingPlayRef.current = false;
    audioRef.current?.play().catch(() => {
      setPlayerError('O navegador bloqueou a reprodução automática. Use o botão Play do player.');
    });
  }, [activeTrack?.id, currentAudio?.url]);

  const playTrack = useCallback((track) => {
    if (!track) return;
    setPlayerError('');
    setIsPlaying(false);
    if (activeTrack?.id === track.id && currentAudio?.url) {
      audioRef.current?.play().catch(() => {
        setPlayerError('Não foi possível iniciar esta faixa. Use os controles do player.');
      });
      return;
    }
    pendingPlayRef.current = true;
    setActiveTrackId(track.id);
  }, [activeTrack?.id, currentAudio?.url]);

  const toggleTrackPlayback = (track) => {
    if (activeTrack?.id === track.id && isPlaying) {
      audioRef.current?.pause();
      return;
    }
    playTrack(track);
  };

  const changeTrack = (direction) => {
    const nextTrack = getAdjacentMusicTrack(visibleTracks, activeTrack?.id, direction);
    if (nextTrack) playTrack(nextTrack);
  };

  const selectTab = (tab) => {
    setActiveTab(tab);
    setSearch('');
    const nextTrack = (tab === 'mine' ? tracks.filter((track) => track.source === 'library') : tracks)[0];
    if (nextTrack) playTrack(nextTrack);
  };

  useEffect(() => {
    const controller = (trackId) => {
      const track = tracks.find((item) => item.id === trackId);
      if (track) playTrack(track);
    };
    controllerRef.current = controller;
    return () => {
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [controllerRef, playTrack, tracks]);

  return (
    <section
      ref={panelRef}
      className={`feed-music-popover${isOpen ? '' : ' closed'}`}
      role="dialog"
      aria-label="Player de música"
      aria-hidden={!isOpen}
    >
      <label className="feed-music-search">
        <Icon name="search" size={17} />
        <input
          type="search"
          placeholder="Pesquisar por músicas"
          aria-label="Pesquisar por músicas"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <nav className="feed-music-tabs" aria-label="Seções do player">
        <button
          className={activeTab === 'main' ? 'active' : ''}
          type="button"
          aria-pressed={activeTab === 'main'}
          onClick={() => selectTab('main')}
        >Principal</button>
        <button
          className={activeTab === 'mine' ? 'active' : ''}
          type="button"
          aria-pressed={activeTab === 'mine'}
          onClick={() => selectTab('mine')}
        >Minhas músicas</button>
      </nav>
      {activeTab === 'main' && (
        <section className="feed-music-mix">
          <button
            type="button"
            className="feed-music-mix-play"
            aria-label="Tocar mix de músicas"
            disabled={!visibleTracks.length}
            onClick={() => playTrack(visibleTracks[0])}
          >▶</button>
          <h2>Ouvir Juntai Mix</h2>
          <p>Suas músicas e faixas compartilhadas no Feed</p>
        </section>
      )}
      {libraryError && <p className="feed-music-error" role="alert">{libraryError}</p>}
      <div className="feed-music-section-heading">
        <h3>{activeTab === 'mine' ? 'Minhas faixas' : 'Faixas para você'}</h3>
        <span>{visibleTracks.length} {visibleTracks.length === 1 ? 'faixa' : 'faixas'}</span>
      </div>
      {visibleTracks.length ? (
        <div className="feed-music-list" aria-label="Lista de faixas">
          {visibleTracks.map((track) => (
            <button
              className={`feed-music-track${track.id === activeTrack?.id ? ' active' : ''}`}
              key={track.id}
              type="button"
              aria-pressed={track.id === activeTrack?.id}
              aria-label={`${activeTrack?.id === track.id && isPlaying ? 'Pausar' : 'Tocar'} ${track.title} por ${track.artist}`}
              onClick={() => toggleTrackPlayback(track)}
            >
              <span className="feed-music-track-number">{track.id === activeTrack?.id && isPlaying ? 'Ⅱ' : '▶'}</span>
              <span className="feed-music-track-details">
                <strong>{track.title}</strong>
                <span>{track.artist}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="feed-music-empty">
          {activeTab === 'mine'
            ? 'Adicione arquivos de áudio na página Músicas para vê-los aqui.'
            : 'Adicione uma música à sua biblioteca ou compartilhe um áudio no Feed.'}
        </p>
      )}
      <div className="feed-music-current">
        <div className="feed-music-now">
          <span className="feed-music-art"><Icon name="music" size={18} /></span>
          <span><strong>{activeTrack?.title || 'Nenhuma faixa selecionada'}</strong><small>{activeTrack?.artist || 'Escolha uma música para tocar'}</small></span>
        </div>
        <div className="feed-music-controls">
          <button
            type="button"
            aria-label="Faixa anterior"
            title="Faixa anterior"
            disabled={visibleTracks.length < 2}
            onClick={() => changeTrack(-1)}
          >◀◀</button>
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={currentAudio?.url || undefined}
            aria-label={`Reproduzir ${activeTrack?.title || 'faixa selecionada'}`}
            onPlay={() => {
              setIsPlaying(true);
              setPlayerError('');
            }}
            onPause={() => setIsPlaying(false)}
            onEnded={() => changeTrack(1)}
            onError={() => setPlayerError('O navegador não conseguiu reproduzir este formato de áudio.')}
          />
          <button
            type="button"
            aria-label="Próxima faixa"
            title="Próxima faixa"
            disabled={visibleTracks.length < 2}
            onClick={() => changeTrack(1)}
          >▶▶</button>
        </div>
        {(currentAudio?.error || playerError) && (
          <p className="feed-music-error" role="alert">{currentAudio?.error || playerError}</p>
        )}
        {activeTrack && !currentAudio?.url && !currentAudio?.error && (
          <p className="feed-music-status">Carregando faixa...</p>
        )}
        <span className="feed-music-play-status" aria-live="polite">{isPlaying ? 'Reproduzindo' : ''}</span>
      </div>
    </section>
  );
}

export default function Feed({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const ownerId = user?.id || user?.email || 'local-user';
  const [initialState] = useState(() => loadSavedPosts(user));
  const [musicLibraryState] = useState(() => loadMusicLibraryTracks(ownerId));
  const [message, setMessage] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [videoFile, setVideoFile] = useState(null);
  const [musicFile, setMusicFile] = useState(null);
  const [selectedMood, setSelectedMood] = useState(null);
  const [isMoodPickerOpen, setIsMoodPickerOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [audience, setAudience] = useState('friend');
  const [selectedCommunityId, setSelectedCommunityId] = useState(initialState.communities[0]?.id || '');
  const [posts, setPosts] = useState(initialState.posts);
  const [globalPosts, setGlobalPosts] = useState([]);
  const [globalFeedError, setGlobalFeedError] = useState('');
  const [registeredAccounts, setRegisteredAccounts] = useState(initialState.accounts);
  const [communities, setCommunities] = useState(initialState.communities);
  const [likedPosts, setLikedPosts] = useState({});
  const [selectedAuthorId, setSelectedAuthorId] = useState(null);
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const composerRef = useRef(null);
  const photoInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const musicInputRef = useRef(null);
  const musicPlayerControllerRef = useRef(null);
  const pendingPostIdRef = useRef('');
  const requestedSection = searchParams.get('section');
  const feedSection = isFeedSection(requestedSection) ? requestedSection : 'publications';
  const requestedTypeFilter = searchParams.get('type');
  const activeFilter = filters.some((filter) => filter.id === requestedTypeFilter)
    ? requestedTypeFilter
    : 'all';
  const setActiveFilter = (filterId) => {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      if (filterId === 'all') nextParams.delete('type');
      else nextParams.set('type', filterId);
      return nextParams;
    }, { replace: true });
  };

  const author = user?.name || 'Você';
  const initials = getInitials(author);
  const mediaCredentials = user?.email ? getAccountPresenceCredentials(user.email) : null;

  const savePosts = (updatedPosts) => {
    if (initialState.error) throw new Error(initialState.error);
    const userPosts = updatedPosts.filter((post) => post.ownerId === ownerId);
    localStorage.setItem(getAccountStorageKey(postsStorageKey, ownerId), JSON.stringify(userPosts));
    setPosts([
      ...userPosts,
      ...posts.filter((post) => post.ownerId !== ownerId),
    ]);
    window.dispatchEvent(new Event(postsChangedEvent));
  };

  useEffect(() => {
    const refreshPosts = () => {
      const savedState = loadSavedPosts(user);
      if (savedState.error) {
        setError(savedState.error);
        return;
      }
      setPosts(savedState.posts);
      setRegisteredAccounts(savedState.accounts);
      setCommunities(savedState.communities);
    };
    window.addEventListener(postsChangedEvent, refreshPosts);
    window.addEventListener('storage', refreshPosts);
    const unsubscribeFriendships = subscribeToFriendState(refreshPosts);
    return () => {
      window.removeEventListener(postsChangedEvent, refreshPosts);
      window.removeEventListener('storage', refreshPosts);
      unsubscribeFriendships();
    };
  }, [user]);

  useEffect(() => {
    if (!user?.email) return undefined;
    let isActive = true;

    const refreshGlobalFeed = async (syncLocalPosts = false) => {
      try {
        const credentials = getAccountPresenceCredentials(user.email);
        if (syncLocalPosts) {
          const ownFriendPosts = initialState.posts.filter((post) => (
            post.ownerId === ownerId
            && post.sourceType === 'friend'
          ));
          for (const post of ownFriendPosts) {
            const attachments = [];
            const files = [];
            for (const attachment of post.attachments || []) {
              const file = await getFeedMedia(attachment.id, ownerId);
              if (!file) {
                throw new Error(`O arquivo ${attachment.name} não está mais disponível para sincronização.`);
              }
              const mimeType = attachment.mimeType
                || getMediaMimeType({
                  name: attachment.name,
                  size: file.size,
                  type: file.type || '',
                }, attachment.type);
              if (!mimeType) {
                throw new Error(`O formato do arquivo ${attachment.name} não é aceito para compartilhamento global.`);
              }
              const globalAttachment = { ...attachment, mimeType };
              attachments.push(globalAttachment);
              files.push({ attachment: globalAttachment, file });
            }
            const content = post.content.trim()
              || (post.attachments?.some((attachment) => attachment.type === 'photo')
                ? 'Compartilhou uma foto.'
                : post.attachments?.some((attachment) => attachment.type === 'video')
                  ? 'Compartilhou um vídeo.'
                  : post.attachments?.some((attachment) => attachment.type === 'music')
                    ? 'Compartilhou uma música.'
                    : '');
            if (!content && !post.mood) continue;
            await createGlobalFeedPost(credentials, {
              clientId: post.id,
              content,
              mood: post.mood || null,
              attachments,
            });
            for (const { attachment, file } of files) {
              await uploadGlobalFeedMedia(credentials, post.id, attachment, file);
            }
          }
        }

        const state = await getGlobalFeed(credentials);
        if (!isActive) return;
        setGlobalPosts(state.posts.map((post) => ({
          ...post,
          initials: getInitials(post.author),
          avatar: '',
        })));
        setRegisteredAccounts((currentAccounts) => {
          const accountsById = new Map(currentAccounts.map((account) => [account.id, account]));
          state.posts.forEach((post) => {
            if (!accountsById.has(post.ownerId)) {
              accountsById.set(post.ownerId, {
                id: post.ownerId,
                name: post.author,
                email: post.email,
                ra: '',
                profilePhoto: null,
                legacyIds: [],
              });
            }
          });
          return [...accountsById.values()];
        });
        setGlobalFeedError('');
      } catch (loadError) {
        if (!isActive) return;
        setGlobalFeedError(loadError instanceof Error
          ? loadError.message
          : 'Não foi possível carregar as publicações dos amigos.');
      }
    };

    refreshGlobalFeed(true);
    const refreshTimer = window.setInterval(() => refreshGlobalFeed(), 30_000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [initialState.posts, ownerId, user?.email]);

  useEffect(() => {
    const clearAuthorFilter = () => setSelectedAuthorId(null);
    window.addEventListener(feedMenuNavigationEvent, clearAuthorFilter);
    return () => window.removeEventListener(feedMenuNavigationEvent, clearAuthorFilter);
  }, []);

  useEffect(() => {
    if (selectedAuthorId) {
      document.getElementById('feed-posts')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const pendingPostId = pendingPostIdRef.current;
    if (!pendingPostId || activeFilter !== 'all') return;
    const targetPost = document.getElementById(`post-${pendingPostId}`);
    if (!targetPost) return;
    targetPost.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pendingPostIdRef.current = '';
  }, [activeFilter, posts, selectedAuthorId]);

  const showPost = (post) => {
    if (!post) return;
    if (activeFilter === 'all' && !selectedAuthorId) {
      document.getElementById(`post-${post.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    pendingPostIdRef.current = post.id;
    setSelectedAuthorId(null);
    setActiveFilter('all');
  };

  const publishPost = async (event) => {
    event.preventDefault();
    const content = message.trim();
    if (!content && !photoFile && !videoFile && !musicFile && !selectedMood) return;
    if (error) return;
    const selectedCommunity = communities.find((community) => community.id === selectedCommunityId);
    if (audience === 'community' && !selectedCommunity) {
      setError('Entre em uma comunidade para publicar para o grupo.');
      return;
    }

    setError('');
    setNotice('');
    setIsPublishing(true);
    const attachments = [];
    const pendingUploads = [];
    const newPost = {
      id: createPostId(),
      createdAt: new Date().toISOString(),
      author,
      initials,
      avatar: 'avatar-blue',
      time: 'agora',
      content,
      cover: false,
      likes: 0,
      comments: 0,
      sourceType: audience,
      sourceName: audience === 'friend' ? 'Amigos' : selectedCommunity.name,
      ownerId,
      communityId: audience === 'community' ? selectedCommunity.id : null,
      mood: selectedMood,
      attachments,
    };

    try {
      for (const [type, file] of [
        ['photo', photoFile],
        ['video', videoFile],
        ['music', musicFile],
      ]) {
        if (!file) continue;
        const id = createPostId();
        await saveFeedMedia(id, file, ownerId);
        const attachment = {
          id,
          type,
          name: file.name,
          mimeType: getMediaMimeType(file, type),
        };
        attachments.push(attachment);
        pendingUploads.push({ attachment, file });
      }
      if (audience === 'friend') {
        const credentials = getAccountPresenceCredentials(user?.email);
        const sharedPost = await createGlobalFeedPost(credentials, {
          clientId: newPost.id,
          content: content
            || (photoFile
              ? 'Compartilhou uma foto.'
              : videoFile
                ? 'Compartilhou um vídeo.'
                : musicFile
                  ? 'Compartilhou uma música.'
                  : ''),
          mood: selectedMood,
          attachments,
        });
        for (const { attachment, file } of pendingUploads) {
          await uploadGlobalFeedMedia(credentials, newPost.id, attachment, file);
        }
        setGlobalPosts((currentPosts) => [
          sharedPost,
          ...currentPosts.filter((post) => post.id !== sharedPost.id),
        ]);
      }
      savePosts([newPost, ...posts]);
      setMessage('');
      setPhotoFile(null);
      setVideoFile(null);
      setMusicFile(null);
      setSelectedMood(null);
      setIsMoodPickerOpen(false);
      setNotice(audience === 'friend'
        ? 'Sua publicação foi compartilhada com seus amigos.'
        : `Sua publicação foi compartilhada com ${selectedCommunity.name}.`);
      if (audience === 'friend') {
        try {
          const credentials = getAccountPresenceCredentials(user?.email);
          await publishGlobalNotification(credentials, {
            type: musicFile ? 'music' : videoFile ? 'video' : 'post',
            title: musicFile ? 'Nova música no Feed' : videoFile ? 'Novo vídeo no Feed' : 'Nova publicação',
            message: musicFile
              ? `${author} publicou uma música no Feed.`
              : videoFile
                ? `${author} publicou um vídeo no Feed.`
                : `${author} publicou no Feed.`,
            path: '/feed',
          });
        } catch (notificationError) {
          setError(`Publicação salva, mas não foi possível notificar seus amigos: ${notificationError instanceof Error ? notificationError.message : 'erro desconhecido.'}`);
        }
      }
    } catch (saveError) {
      const cleanupErrors = [];
      if (audience === 'friend') {
        try {
          const credentials = getAccountPresenceCredentials(user?.email);
          await deleteGlobalFeedPost(credentials, newPost.id);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError instanceof Error
            ? cleanupError.message
            : 'Falha ao remover publicação temporária do servidor.');
        }
      }
      for (const attachment of attachments) {
        try {
          await deleteFeedMedia(attachment.id, ownerId);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : 'Falha ao remover anexo temporário.');
        }
      }
      const message = saveError instanceof Error ? saveError.message : 'Não foi possível publicar.';
      setError(cleanupErrors.length
        ? `${message} Também não foi possível limpar os anexos temporários: ${cleanupErrors.join('; ')}`
        : message);
      setNotice('');
    } finally {
      setIsPublishing(false);
    }
  };

  const deletePost = async (post) => {
    if (post.ownerId !== ownerId) return;
    const updatedPosts = posts.filter((item) => item.id !== post.id);

    try {
      if (post.sourceType === 'friend') {
        const credentials = getAccountPresenceCredentials(user?.email);
        await deleteGlobalFeedPost(credentials, post.id);
        setGlobalPosts((currentPosts) => currentPosts.filter((item) => item.id !== post.id));
      }
      savePosts(updatedPosts);
      setError('');
      const cleanupErrors = [];
      for (const attachment of post.attachments || []) {
        try {
          await deleteFeedMedia(attachment.id, ownerId);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : 'Falha ao remover anexo.');
        }
      }
      setNotice(cleanupErrors.length
        ? `A publicação foi excluída, mas houve um erro ao remover anexos: ${cleanupErrors.join('; ')}`
        : 'Sua publicação foi excluída.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a publicação.');
      setNotice('');
    }
  };

  const toggleLike = async (postId) => {
    const wasLiked = Boolean(likedPosts[postId]);
    const post = feedPosts.find((item) => item.id === postId);
    setLikedPosts((current) => ({ ...current, [postId]: !current[postId] }));

    if (wasLiked || !post?.ownerId || !user?.id) return;

    try {
      const recipient = listRegisteredAccounts().find((account) => (
        account.id === post.ownerId || account.email.toLowerCase() === post.ownerId.toLowerCase()
      ));
      if (!recipient || recipient.id === user.id) return;

      const credentials = getAccountPresenceCredentials(user.email);
      await publishGlobalNotification(credentials, {
        type: 'reaction',
        title: 'Curtiram sua publicação',
        message: `${author} curtiu sua publicação.`,
        path: '/feed',
        recipientId: recipient.id,
      });
    } catch (notificationError) {
      setError(notificationError instanceof Error
        ? `A curtida foi registrada, mas a notificação falhou: ${notificationError.message}`
        : 'A curtida foi registrada, mas não foi possível enviar a notificação.');
    }
  };

  const accountById = new Map(registeredAccounts.map((account) => [account.id, account]));
  const mergedPostsById = new Map(globalPosts.map((post) => [post.id, post]));
  posts.forEach((post) => {
    if (!mergedPostsById.has(post.id)) mergedPostsById.set(post.id, post);
  });
  const feedPosts = [...mergedPostsById.values()];
  const postsWithRegisteredAuthors = feedPosts.map((post) => {
    const authorAccount = accountById.get(post.ownerId)
      || registeredAccounts.find((account) => account.email.toLowerCase() === post.ownerId.toLowerCase());
    return authorAccount
      ? {
        ...post,
        author: authorAccount.name,
        initials: getInitials(authorAccount.name),
        avatarPhoto: authorAccount.profilePhoto,
      }
      : post;
  });
  const musicTracks = getFeedMusicTracks(postsWithRegisteredAuthors, musicLibraryState.tracks);
  const currentAccount = registeredAccounts.find((account) => (
    account.id === ownerId || account.email.toLowerCase() === ownerId.toLowerCase()
  ));
  const latestStoryByAccount = new Map();
  postsWithRegisteredAuthors.forEach((post) => {
    const account = accountById.get(post.ownerId)
      || registeredAccounts.find((registeredAccount) => (
        registeredAccount.email.toLowerCase() === post.ownerId.toLowerCase()
      ));
    if (account && !latestStoryByAccount.has(account.id)) {
      latestStoryByAccount.set(account.id, { account, post });
    }
  });
  const ownStory = currentAccount ? latestStoryByAccount.get(currentAccount.id) : null;
  const otherStories = Array.from(latestStoryByAccount.values())
    .filter((story) => story.account.id !== currentAccount?.id)
    .map((story, index) => ({ ...story, theme: storyThemes[index % storyThemes.length] }));
  const selectedAccount = registeredAccounts.find((account) => account.id === selectedAuthorId);
  const postsForSelectedAuthor = selectedAccount
    ? postsWithRegisteredAuthors.filter((post) => (
      post.ownerId === selectedAccount.id
      || post.ownerId.toLowerCase() === selectedAccount.email.toLowerCase()
    ))
    : postsWithRegisteredAuthors;
  const likedPostIds = new Set(Object.keys(likedPosts).filter((postId) => likedPosts[postId]));
  const postsInFeedSection = postsForSelectedAuthor.filter((post) => (
    matchesFeedSection(post, feedSection, likedPostIds)
  ));
  const visiblePosts = activeFilter === 'all'
    ? postsInFeedSection
    : postsInFeedSection.filter((post) => post.sourceType === activeFilter);

  return (
    <section className="feed-page" aria-label="Feed">
      <div className="stories" aria-label="Histórias">
        <button
          className="story-card"
          type="button"
          aria-label={ownStory ? 'Sua última publicação no feed' : 'Criar sua história'}
          onClick={() => {
            if (ownStory) showPost(ownStory.post);
            else composerRef.current?.focus();
          }}
        >
          <Avatar initials={initials} color="avatar-blue" photo={currentAccount?.profilePhoto} />
          {ownStory ? (
            <span className="story-preview">{ownStory.post.content}</span>
          ) : (
            <span className="story-add"><Icon name="plus" size={19} /></span>
          )}
          <span className="story-title">Sua história</span>
        </button>
        {otherStories.map((story) => (
          <button
            className={`story-card ${story.theme}`}
            type="button"
            key={story.account.id}
            aria-label={`Ver feed de ${story.account.name}`}
            title={story.post.content}
            onClick={() => {
              setSelectedAuthorId(story.account.id);
              setActiveFilter('all');
            }}
          >
            <Avatar initials={getInitials(story.account.name)} photo={story.account.profilePhoto} />
            <span className="story-preview">{story.post.content}</span>
            <span className="story-title">{story.account.name}</span>
          </button>
        ))}
        {otherStories.length === 0 && (
          <span className="stories-empty">As publicações dos seus amigos e grupos aparecerão aqui.</span>
        )}
      </div>

      <form className="surface-card composer" onSubmit={publishPost}>
        <div className="composer-top">
          <Avatar initials={initials} color="avatar-blue" />
          <textarea
            ref={composerRef}
            aria-label="Escreva uma publicação"
            placeholder="O que você quer compartilhar?"
            rows={2}
            maxLength={2000}
            disabled={isPublishing}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setError('');
              setNotice('');
            }}
          />
        </div>
        {photoFile && (
          <div className="composer-attachment-preview">
            <ComposerMediaPreview file={photoFile} type="photo" />
            <span>{photoFile.name}</span>
            <button type="button" aria-label="Remover foto" disabled={isPublishing} onClick={() => setPhotoFile(null)}>Remover</button>
          </div>
        )}
        {videoFile && (
          <div className="composer-attachment-preview composer-video-preview">
            <ComposerMediaPreview file={videoFile} type="video" />
            <span>{videoFile.name}</span>
            <button type="button" aria-label="Remover vídeo" disabled={isPublishing} onClick={() => setVideoFile(null)}>Remover</button>
          </div>
        )}
        {musicFile && (
          <div className="composer-attachment-preview composer-audio-preview">
            <span><Icon name="music" size={16} /> {musicFile.name}</span>
            <ComposerMediaPreview file={musicFile} type="music" />
            <button type="button" aria-label="Remover música" disabled={isPublishing} onClick={() => setMusicFile(null)}>Remover</button>
          </div>
        )}
        {selectedMood && (
          <div className="composer-mood-preview">
            <span>{selectedMood.emoji} Sentindo-se {selectedMood.label.toLocaleLowerCase('pt-BR')}</span>
            <button type="button" disabled={isPublishing} onClick={() => setSelectedMood(null)}>Remover humor</button>
          </div>
        )}
        {isMoodPickerOpen && (
          <div className="composer-mood-picker" role="group" aria-label="Escolha seu humor">
            {moodOptions.map((mood) => (
              <button
                type="button"
                key={mood.label}
                aria-pressed={selectedMood?.label === mood.label}
                disabled={isPublishing}
                onClick={() => {
                  setSelectedMood(mood);
                  setIsMoodPickerOpen(false);
                }}
              >
                {mood.emoji} {mood.label}
              </button>
            ))}
          </div>
        )}
        <input
          ref={photoInputRef}
          className="composer-file-input"
          type="file"
          accept="image/*"
          aria-label="Escolher foto para a publicação"
          disabled={isPublishing}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0] || null;
            event.currentTarget.value = '';
            if (file && !isValidMediaFile(file, 'photo')) {
              setError('Escolha um arquivo de imagem válido.');
              return;
            }
            setPhotoFile(file);
            setError('');
            setNotice('');
          }}
        />
        <input
          ref={videoInputRef}
          className="composer-file-input"
          type="file"
          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
          aria-label="Escolher vídeo para a publicação"
          disabled={isPublishing}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0] || null;
            event.currentTarget.value = '';
            if (file && !isValidMediaFile(file, 'video')) {
              setError('Escolha um vídeo válido de até 10 MB (MP4, WebM ou MOV).');
              return;
            }
            setVideoFile(file);
            setError('');
            setNotice('');
          }}
        />
        <input
          ref={musicInputRef}
          className="composer-file-input"
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.webm"
          aria-label="Escolher música para a publicação"
          disabled={isPublishing}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0] || null;
            event.currentTarget.value = '';
            if (file && !isValidMediaFile(file, 'music')) {
              setError('Escolha um arquivo de áudio válido.');
              return;
            }
            setMusicFile(file);
            setError('');
            setNotice('');
          }}
        />
        <div className="composer-bottom">
          <div className="composer-tools">
            <button className="composer-tool" type="button" disabled={isPublishing} onClick={() => photoInputRef.current?.click()}>
              <Icon name="image" size={17} /><span>Foto</span>
            </button>
            <button className="composer-tool" type="button" disabled={isPublishing} onClick={() => videoInputRef.current?.click()}>
              <Icon name="video" size={17} /><span>Vídeo</span>
            </button>
            <button className="composer-tool" type="button" disabled={isPublishing} onClick={() => musicInputRef.current?.click()}>
              <Icon name="music" size={17} /><span>Música</span>
            </button>
            <button
              className="composer-tool"
              type="button"
              aria-expanded={isMoodPickerOpen}
              disabled={isPublishing}
              onClick={() => setIsMoodPickerOpen((open) => !open)}
            >
              <Icon name="smile" size={17} /><span>{selectedMood ? `Humor ${selectedMood.emoji}` : 'Humor'}</span>
            </button>
          </div>
          <div className="composer-publish-controls">
            <label className="composer-audience-label">
              <span>Compartilhar com</span>
              <select
                aria-label="Compartilhar com"
                value={audience}
                disabled={isPublishing}
                onChange={(event) => {
                  setAudience(event.target.value);
                  setError('');
                }}
              >
                <option value="friend">Amigos</option>
                <option value="community">Comunidades</option>
              </select>
            </label>
            {audience === 'community' && communities.length > 0 && (
              <label className="composer-audience-label">
                <span>Grupo</span>
                <select
                  aria-label="Escolher comunidade"
                  value={selectedCommunityId}
                  disabled={isPublishing}
                  onChange={(event) => setSelectedCommunityId(event.target.value)}
                >
                  {communities.map((community) => (
                    <option key={community.id} value={community.id}>{community.name}</option>
                  ))}
                </select>
              </label>
            )}
            {audience === 'community' && communities.length === 0 && (
              <span className="composer-audience-label">Entre em um grupo para publicar</span>
            )}
            <button
              className="primary-button"
              type="submit"
              disabled={(!message.trim() && !photoFile && !videoFile && !musicFile && !selectedMood)
                || Boolean(error)
                || isPublishing
                || (audience === 'community' && !communities.length)}
            >
              {isPublishing ? 'Publicando...' : 'Publicar'}
            </button>
          </div>
        </div>
      </form>

      <FeedMusicPlayer
        tracks={musicTracks}
        libraryError={musicLibraryState.error}
        controllerRef={musicPlayerControllerRef}
        userEmail={user?.email}
      />

      {error && <p className="feed-feedback error" role="alert">{error}</p>}
      {globalFeedError && <p className="feed-feedback error" role="alert">{globalFeedError}</p>}
      {notice && <p className="feed-feedback success" role="status">{notice}</p>}

      {selectedAccount && (
        <div className="feed-author-filter surface-card">
          <p>Feed de <strong>{selectedAccount.name}</strong> · {postsForSelectedAuthor.length} publicações</p>
          <button type="button" onClick={() => setSelectedAuthorId(null)}>Ver feed completo</button>
        </div>
      )}

      <div className="feed-list-heading">
        <h2>{selectedAccount
          ? `Publicações de ${selectedAccount.name}`
          : feedSection === 'publications'
            ? 'Publicações recentes'
            : feedSection === 'photos'
              ? 'Fotos'
              : feedSection === 'friends'
                ? 'Publicações de amigos'
                : 'Publicações com reações'}</h2>
        <span>{visiblePosts.length} {visiblePosts.length === 1 ? 'publicação' : 'publicações'}</span>
      </div>

      <nav className="feed-filter-tabs" role="tablist" aria-label="Filtrar publicações">
        {filters.map((filter) => {
          const count = filter.id === 'all'
            ? postsInFeedSection.length
            : postsInFeedSection.filter((post) => post.sourceType === filter.id).length;
          const isSelected = activeFilter === filter.id;
          return (
            <button
              className={`feed-filter-tab${isSelected ? ' selected' : ''}`}
              id={`feed-filter-${filter.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="feed-posts"
              key={filter.id}
              onClick={() => setActiveFilter(filter.id)}
            >
              {filter.label}<span>{count}</span>
            </button>
          );
        })}
      </nav>

      <div id="feed-posts" role="tabpanel" aria-labelledby={`feed-filter-${activeFilter}`}>
        {visiblePosts.length ? visiblePosts.map((post) => {
          const isLiked = Boolean(likedPosts[post.id]);
          const isOwnPost = post.ownerId === ownerId;
          return (
            <article className="surface-card post-card" id={`post-${post.id}`} key={post.id}>
              <header className="post-header">
                <Avatar initials={post.initials} color={post.avatar} photo={post.avatarPhoto} />
                <div className="post-heading">
                  <div className="post-author">{post.author}</div>
                  <div className="post-time">
                    <time dateTime={post.createdAt || undefined}>{formatPublicationDate(post.createdAt)}</time>
                    <span> · {post.sourceName}</span>
                  </div>
                </div>
                {!isOwnPost && post.sourceType === 'community' && <button className="follow-button" type="button">Seguir</button>}
                {isOwnPost && (
                  <button
                    className="post-delete-button"
                    type="button"
                    aria-label={`Excluir publicação de ${post.author}`}
                    disabled={Boolean(initialState.error)}
                    onClick={() => deletePost(post)}
                  >
                    <Icon name="trash" size={16} /> Excluir
                  </button>
                )}
              </header>
              {post.mood && (
                <div className="post-mood">{post.mood.emoji} Sentindo-se {post.mood.label.toLocaleLowerCase('pt-BR')}</div>
              )}
              {post.content && <p className="post-copy">{post.content}</p>}
              {post.attachments?.map((attachment) => (
                <PostAttachment
                  key={attachment.id}
                  attachment={attachment}
                  ownerId={post.ownerId}
                  postId={post.id}
                  credentials={mediaCredentials}
                  onPlayTrack={() => musicPlayerControllerRef.current?.(`post:${post.id}:${attachment.id}`)}
                />
              ))}
              {post.cover && (
                <div className="post-visual" role="img" aria-label="Ilustração de pôr do sol sobre montanhas">
                  <span className="visual-label"><Icon name="sparkles" size={14} /> INSPIRAÇÃO DO DIA</span>
                </div>
              )}
              <div className="post-metrics">
                <span className="post-metric"><Icon name="heart" size={15} /> {post.likes + (isLiked ? 1 : 0)} curtidas</span>
                <span>{post.comments} comentários</span>
              </div>
              <div className="post-actions">
                <button className={`post-action ${isLiked ? 'liked' : ''}`} type="button" onClick={() => toggleLike(post.id)} aria-pressed={isLiked}>
                  <Icon name="heart" size={17} /> Curtir
                </button>
                <button className="post-action" type="button"><Icon name="comment" size={17} /> Comentar</button>
                <button className="post-action" type="button"><Icon name="share" size={17} /> Compartilhar</button>
              </div>
            </article>
          );
        }) : (
          <div className="surface-card feed-empty-state">
            <h2>{selectedAccount
              ? `Nenhuma publicação de ${selectedAccount.name} nesta categoria`
              : feedSection === 'photos'
                ? 'Nenhuma foto publicada ainda'
                : feedSection === 'friends'
                  ? 'Nenhuma publicação de amigos ainda'
                  : feedSection === 'reactions'
                    ? 'Nenhuma publicação com reações ainda'
                    : 'Nenhuma publicação de usuários cadastrados'}</h2>
            <p>{selectedAccount
              ? 'Escolha outra categoria ou volte para o feed completo.'
              : feedSection === 'photos'
                ? 'As fotos compartilhadas por você e pelos seus amigos aparecerão aqui.'
                : feedSection === 'friends'
                  ? 'As publicações dos seus amigos aparecerão aqui.'
                  : feedSection === 'reactions'
                    ? 'Publicações curtidas ou comentadas aparecerão aqui.'
                    : 'Quando você ou outro usuário publicar no Juntai, a publicação aparecerá aqui.'}</p>
          </div>
        )}
      </div>
    </section>
  );
}
