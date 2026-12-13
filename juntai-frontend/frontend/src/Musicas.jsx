import { useEffect, useState } from 'react';
import { readAccountStorage, writeAccountStorage } from './accountStorage';
import { getAccountPresenceCredentials } from './auth';
import { publishGlobalNotification } from './accountApi';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { deleteMusicFile, getMusicFile, saveMusicFile } from './musicStorage';
import { useFavorites } from './favoriteStorage';

const musicStorageKey = 'juntai:music-list';
const defaultSongs = [
  { id: 'queen', title: 'Bohemian Rhapsody', artist: 'Queen', duration: '5:55', fileId: null },
  { id: 'weeknd', title: 'Blinding Lights', artist: 'The Weeknd', duration: '3:20', fileId: null },
  { id: 'evidencias', title: 'Evidências', artist: 'Chitãozinho & Xororó', duration: '4:40', fileId: null },
  { id: 'aquarela', title: 'Aquarela', artist: 'Toquinho', duration: '3:15', fileId: null },
  { id: 'shape-of-you', title: 'Shape of You', artist: 'Ed Sheeran', duration: '3:53', fileId: null },
];

function isSongList(value) {
  return Array.isArray(value) && value.every((song) => (
    song
    && typeof song.id === 'string'
    && typeof song.title === 'string'
    && typeof song.artist === 'string'
    && typeof song.duration === 'string'
    && (song.fileId === null || typeof song.fileId === 'string')
  ));
}

function loadMusicState() {
  try {
    const storedSongs = readAccountStorage(musicStorageKey);
    if (storedSongs === null) return { songs: defaultSongs, error: '' };

    const songs = JSON.parse(storedSongs);
    if (!isSongList(songs)) throw new Error('A lista de músicas salva está inválida.');
    return { songs, error: '' };
  } catch (loadError) {
    return {
      songs: defaultSongs,
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar as músicas.',
    };
  }
}

function createSongId() {
  return globalThis.crypto?.randomUUID?.() || `music-${Date.now()}-${Math.random()}`;
}

export default function Musicas({ user }) {
  const [initialState] = useState(loadMusicState);
  const [songs, setSongs] = useState(initialState.songs);
  const [activeSongId, setActiveSongId] = useState(initialState.songs[0]?.id || null);
  const [audioState, setAudioState] = useState({ songId: null, url: '', error: '' });
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [form, setForm] = useState({ title: '', artist: '', file: null });
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const { favorites, error: favoriteError, toggleFavorite } = useFavorites();

  const activeSong = songs.find((song) => song.id === activeSongId) || null;
  const currentAudioState = audioState.songId === activeSong?.id ? audioState : null;
  const isLoadingAudio = Boolean(activeSong?.fileId) && currentAudioState === null;

  useEffect(() => {
    if (!activeSong?.fileId) return undefined;

    let cancelled = false;
    let audioUrl = '';
    getMusicFile(activeSong.fileId)
      .then((file) => {
        if (!file) throw new Error('O arquivo desta música não foi encontrado.');
        audioUrl = URL.createObjectURL(file);
        if (cancelled) {
          URL.revokeObjectURL(audioUrl);
          return;
        }
        setAudioState({ songId: activeSong.id, url: audioUrl, error: '' });
      })
      .catch((audioError) => {
        if (!cancelled) {
          setAudioState({
            songId: activeSong.id,
            url: '',
            error: audioError instanceof Error ? audioError.message : 'Não foi possível carregar o áudio.',
          });
        }
      });

    return () => {
      cancelled = true;
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [activeSong?.id, activeSong?.fileId]);

  const persistSongs = (updatedSongs) => {
    writeAccountStorage(musicStorageKey, JSON.stringify(updatedSongs));
    setSongs(updatedSongs);
  };

  const addSong = async (event) => {
    event.preventDefault();
    const title = form.title.trim();
    const artist = form.artist.trim();
    if (!title || !artist || !form.file) {
      setError('Informe o título, o artista e selecione um arquivo de áudio.');
      return;
    }
    if (!form.file.type.startsWith('audio/')) {
      setError('Selecione um arquivo de áudio válido.');
      return;
    }

    setError('');
    setNotice('');
    setIsSaving(true);
    const id = createSongId();
    const newSong = { id, title, artist, duration: 'Arquivo local', fileId: id };

    try {
      await saveMusicFile(id, form.file);
      try {
        persistSongs([...songs, newSong]);
      } catch (storageError) {
        try {
          await deleteMusicFile(id);
        } catch (cleanupError) {
          throw new Error(`Não foi possível salvar a música nem remover o arquivo temporário: ${cleanupError.message}`);
        }
        throw storageError;
      }

      setActiveSongId(id);
      setForm({ title: '', artist: '', file: null });
      setIsAddOpen(false);
      setNotice(`"${title}" foi adicionada à sua biblioteca.`);
      try {
        const credentials = getAccountPresenceCredentials(user?.email);
        await publishGlobalNotification(credentials, {
          type: 'music',
          title: 'Nova música na biblioteca',
          message: `${user?.name || 'Um amigo'} adicionou "${title}" à biblioteca pessoal de músicas. O arquivo fica no dispositivo de quem publicou.`,
          path: '/musicas',
        });
      } catch (notificationError) {
        setError(`Música adicionada, mas não foi possível notificar seus amigos: ${notificationError instanceof Error ? notificationError.message : 'erro desconhecido.'}`);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível adicionar a música.');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteSong = async () => {
    if (!deleteCandidate) return;

    const songToDelete = deleteCandidate;
    const updatedSongs = songs.filter((song) => song.id !== songToDelete.id);
    setError('');
    setNotice('');
    setIsDeleting(true);

    try {
      persistSongs(updatedSongs);
      setDeleteCandidate(null);
      if (activeSongId === songToDelete.id) setActiveSongId(updatedSongs[0]?.id || null);

      if (songToDelete.fileId) {
        try {
          await deleteMusicFile(songToDelete.fileId);
        } catch (cleanupError) {
          setError(`A música saiu da lista, mas o arquivo não pôde ser apagado: ${cleanupError.message}`);
          return;
        }
      }

      setNotice(`"${songToDelete.title}" foi excluída.`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a música.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section className="music-page">
      <header className="music-heading">
        <div>
          <h1><Icon name="music" size={22} /> Minhas Músicas</h1>
          <p>Adicione seus arquivos de áudio e use os controles do player para ouvi-los.</p>
        </div>
        <button className="add-music-button" type="button" onClick={() => setIsAddOpen(true)}>
          <Icon name="plus" size={17} /> Adicionar música
        </button>
      </header>

      {error && <p className="music-feedback error" role="alert">{error}</p>}
      {notice && <p className="music-feedback success" role="status">{notice}</p>}
      {favoriteError && <p className="music-feedback error" role="alert">{favoriteError}</p>}

      <div className="music-list" aria-label="Biblioteca de músicas">
        {songs.length > 0 ? songs.map((song, index) => (
          <div className={`music-row${song.id === activeSongId ? ' active' : ''}`} key={song.id}>
            <button
              className="music-select-button"
              type="button"
              onClick={() => {
                setActiveSongId(song.id);
                setError('');
                setNotice('');
              }}
              aria-label={`Selecionar ${song.title}`}
            >
              <span className="music-track-number">{song.id === activeSongId ? '▶' : index + 1}</span>
              <span className="music-track-info">
                <strong>{song.title}</strong>
                <span>{song.artist}</span>
              </span>
              <span className="music-duration">{song.duration}</span>
            </button>
            <FavoriteToggle
              className="music-favorite-toggle"
              item={{ type: 'music', id: song.id, title: song.title, subtitle: song.artist }}
              favorites={favorites}
              onToggle={toggleFavorite}
            />
            <button
              className="delete-music-button"
              type="button"
              aria-label={`Excluir ${song.title}`}
              title={`Excluir ${song.title}`}
              onClick={() => {
                setDeleteCandidate(song);
                setError('');
                setNotice('');
              }}
            >
              ×
            </button>
          </div>
        )) : (
          <p className="music-empty-state">Sua biblioteca está vazia. Adicione uma música para começar.</p>
        )}
      </div>

      <section className="music-player" aria-label="Player de música">
        <div className="music-player-track">
          <span className="music-player-art" aria-hidden="true"><Icon name="music" size={20} /></span>
          <div>
            <strong>{activeSong?.title || 'Nenhuma música selecionada'}</strong>
            <span>{activeSong?.artist || 'Adicione uma música à biblioteca'}</span>
          </div>
        </div>
        {activeSong?.fileId ? (
          currentAudioState?.url ? (
            <audio controls preload="metadata" src={currentAudioState.url} aria-label={`Reproduzir ${activeSong.title}`} />
          ) : (
            <span className="music-player-status">
              {currentAudioState?.error || (isLoadingAudio ? 'Carregando áudio...' : 'Preparando áudio...')}
            </span>
          )
        ) : activeSong ? (
          <span className="music-player-status">Faixa de exemplo — adicione um arquivo para reproduzir.</span>
        ) : null}
      </section>

      {isAddOpen && (
        <div className="music-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setIsAddOpen(false);
        }}>
          <section className="music-modal" role="dialog" aria-modal="true" aria-labelledby="add-music-title">
            <header className="music-modal-header">
              <h2 id="add-music-title">Adicionar música</h2>
              <button type="button" aria-label="Fechar" disabled={isSaving} onClick={() => setIsAddOpen(false)}>×</button>
            </header>
            <form onSubmit={addSong}>
              <label className="music-form-field">
                Nome da música
                <input
                  autoFocus
                  maxLength={100}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  required
                />
              </label>
              <label className="music-form-field">
                Artista
                <input
                  maxLength={100}
                  value={form.artist}
                  onChange={(event) => setForm((current) => ({ ...current, artist: event.target.value }))}
                  required
                />
              </label>
              <label className="music-form-field">
                Arquivo de áudio
                <input
                  type="file"
                  accept="audio/*"
                  required
                  onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}
                />
              </label>
              <p className="music-form-help">O arquivo fica salvo somente neste navegador.</p>
              <div className="music-modal-actions">
                <button className="music-cancel-button" type="button" disabled={isSaving} onClick={() => setIsAddOpen(false)}>Cancelar</button>
                <button className="add-music-button" type="submit" disabled={isSaving}>
                  {isSaving ? 'Adicionando...' : 'Adicionar'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {deleteCandidate && (
        <div className="music-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isDeleting) setDeleteCandidate(null);
        }}>
          <section className="music-modal" role="dialog" aria-modal="true" aria-labelledby="delete-music-title">
            <header className="music-modal-header">
              <h2 id="delete-music-title">Excluir música?</h2>
              <button type="button" aria-label="Fechar" disabled={isDeleting} onClick={() => setDeleteCandidate(null)}>×</button>
            </header>
            <p className="delete-music-copy">Deseja remover “{deleteCandidate.title}” da sua biblioteca?</p>
            <div className="music-modal-actions">
              <button className="music-cancel-button" type="button" disabled={isDeleting} onClick={() => setDeleteCandidate(null)}>Cancelar</button>
              <button className="delete-confirm-button" type="button" disabled={isDeleting} onClick={confirmDeleteSong}>
                {isDeleting ? 'Excluindo...' : 'Excluir música'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
