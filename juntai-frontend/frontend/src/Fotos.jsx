import { useEffect, useState } from 'react';
import { readAccountStorage, writeAccountStorage } from './accountStorage';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { getAlbumPhotos, getAllAlbumPhotos, saveAlbumPhoto } from './photoStorage';
import { useFavorites } from './favoriteStorage';

const albumsStorageKey = 'juntai:albums';
const defaultAlbums = [
  { id: 'campus', title: 'Viagem para o Campus', photoCount: 24, cover: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=500&q=80' },
  { id: 'graduation', title: 'Formatura 2026', photoCount: 150, cover: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=500&q=80' },
  { id: 'happy-hour', title: 'Happy Hour Juntai', photoCount: 12, cover: 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=500&q=80' },
  { id: 'design', title: 'Projetos de Design', photoCount: 8, cover: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=500&q=80' },
];

function isAlbumList(value) {
  return Array.isArray(value) && value.every((album) => (
    album
    && typeof album.id === 'string'
    && typeof album.title === 'string'
    && Number.isInteger(album.photoCount)
    && typeof album.cover === 'string'
  ));
}

function getStoredAlbums() {
  const storedAlbums = readAccountStorage(albumsStorageKey);
  if (storedAlbums === null) return defaultAlbums;

  const parsedAlbums = JSON.parse(storedAlbums);
  if (!isAlbumList(parsedAlbums)) {
    throw new Error('A lista de álbuns salva está inválida.');
  }
  return parsedAlbums;
}

function loadAlbumState() {
  try {
    return { albums: getStoredAlbums(), error: '' };
  } catch (loadError) {
    return {
      albums: defaultAlbums,
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar os álbuns.',
    };
  }
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `album-${Date.now()}-${Math.random()}`;
}

export default function Fotos() {
  const [initialState] = useState(loadAlbumState);
  const [albums, setAlbums] = useState(initialState.albums);
  const [albumCovers, setAlbumCovers] = useState({});
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [photoState, setPhotoState] = useState({ albumId: null, version: -1, photos: [] });
  const [photoRefresh, setPhotoRefresh] = useState(0);
  const [albumName, setAlbumName] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const { favorites, error: favoriteError, toggleFavorite } = useFavorites();

  const selectedAlbum = albums.find((album) => album.id === selectedAlbumId);
  const photoStateMatchesSelection = photoState.albumId === selectedAlbumId && photoState.version === photoRefresh;
  const albumPhotos = photoStateMatchesSelection ? photoState.photos : [];
  const isLoadingPhotos = Boolean(selectedAlbumId) && !photoStateMatchesSelection;

  const persistAlbums = (updatedAlbums) => {
    setAlbums(updatedAlbums);
    try {
      writeAccountStorage(albumsStorageKey, JSON.stringify(updatedAlbums));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar os álbuns.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    const objectUrls = [];

    getAllAlbumPhotos()
      .then((photos) => {
        const latestPhotos = new Map();
        photos.forEach((photo) => {
          const current = latestPhotos.get(photo.albumId);
          if (!current || photo.createdAt > current.createdAt) latestPhotos.set(photo.albumId, photo);
        });

        const covers = {};
        latestPhotos.forEach((photo, albumId) => {
          const url = URL.createObjectURL(photo.blob);
          objectUrls.push(url);
          covers[albumId] = url;
        });

        if (cancelled) {
          objectUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        setAlbumCovers(covers);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as fotos.');
      });

    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [photoRefresh]);

  useEffect(() => {
    if (!selectedAlbumId) return undefined;

    let cancelled = false;
    const objectUrls = [];

    getAlbumPhotos(selectedAlbumId)
      .then((photos) => {
        const visiblePhotos = photos.map((photo) => {
          const url = URL.createObjectURL(photo.blob);
          objectUrls.push(url);
          return { ...photo, url };
        });

        if (cancelled) {
          objectUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        setPhotoState({ albumId: selectedAlbumId, version: photoRefresh, photos: visiblePhotos });
      })
      .catch((loadError) => {
        if (!cancelled) {
          setPhotoState({ albumId: selectedAlbumId, version: photoRefresh, photos: [] });
          setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as fotos.');
        }
      });

    return () => {
      cancelled = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [selectedAlbumId, photoRefresh]);

  const createAlbum = (event) => {
    event.preventDefault();
    const title = albumName.trim();
    if (!title) return;

    const newAlbum = { id: createId(), title, photoCount: 0, cover: '' };
    setError('');
    setNotice('');
    persistAlbums([newAlbum, ...albums]);
    setAlbumName('');
    setIsCreateOpen(false);
    setSelectedAlbumId(newAlbum.id);
  };

  const addPhotos = async (event) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!selectedAlbum || files.length === 0) return;

    if (files.some((file) => !file.type.startsWith('image/'))) {
      setError('Selecione somente arquivos de imagem.');
      return;
    }

    setError('');
    setNotice('');
    setIsUploading(true);
    let savedCount = 0;

    try {
      for (const file of files) {
        await saveAlbumPhoto(selectedAlbum.id, file);
        savedCount += 1;
      }

      persistAlbums(albums.map((album) => (
        album.id === selectedAlbum.id
          ? { ...album, photoCount: album.photoCount + savedCount }
          : album
      )));
      setPhotoRefresh((current) => current + 1);
      setNotice(`${savedCount} ${savedCount === 1 ? 'foto adicionada' : 'fotos adicionadas'} ao álbum.`);
    } catch (uploadError) {
      if (savedCount > 0) {
        persistAlbums(albums.map((album) => (
          album.id === selectedAlbum.id
            ? { ...album, photoCount: album.photoCount + savedCount }
            : album
        )));
        setPhotoRefresh((current) => current + 1);
      }
      setError(uploadError instanceof Error ? uploadError.message : 'Não foi possível adicionar as fotos.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section className="photos-page">
      {selectedAlbum ? (
        <>
          <header className="photos-heading album-view-heading">
            <div className="album-view-title">
              <button className="back-to-albums" type="button" onClick={() => setSelectedAlbumId(null)}>
                ← Todos os álbuns
              </button>
              <h1 id="album-detail-title">{selectedAlbum.title}</h1>
              <p>{selectedAlbum.photoCount} {selectedAlbum.photoCount === 1 ? 'foto' : 'fotos'}</p>
            </div>
            <label className={`photo-upload-button${isUploading ? ' uploading' : ''}`}>
              <Icon name="plus" size={17} />
              {isUploading ? 'Adicionando fotos...' : 'Adicionar fotos'}
              <input type="file" accept="image/*" multiple disabled={isUploading} onChange={addPhotos} />
            </label>
          </header>

          {error && <p className="photo-feedback error" role="alert">{error}</p>}
          {notice && <p className="photo-feedback success" role="status">{notice}</p>}
          {favoriteError && <p className="photo-feedback error" role="alert">{favoriteError}</p>}

          {isLoadingPhotos ? (
            <p className="album-empty-state">Carregando fotos...</p>
          ) : albumPhotos.length > 0 ? (
            <div className="album-gallery-grid">
              {albumPhotos.map((photo) => (
                <figure key={photo.id}>
                  <img src={photo.url} alt={photo.name} />
                  <figcaption>{photo.name}</figcaption>
                </figure>
              ))}
            </div>
          ) : selectedAlbum.cover ? (
            <div className="album-cover-preview">
              <figure>
                <img src={selectedAlbum.cover} alt={`Capa do álbum ${selectedAlbum.title}`} />
                <figcaption>Capa do álbum</figcaption>
              </figure>
              <p className="album-preview-note">Esta é a capa de visualização. Adicione fotos do seu dispositivo para montar a galeria deste álbum.</p>
            </div>
          ) : (
            <p className="album-empty-state">Este álbum ainda não tem fotos. Adicione imagens do seu dispositivo para começar a galeria.</p>
          )}
        </>
      ) : (
        <>
          <header className="photos-heading">
            <h1><span aria-hidden="true">📷</span> Meus Álbuns de Fotos</h1>
            <button className="create-album-button" type="button" onClick={() => setIsCreateOpen(true)}>
              <Icon name="plus" size={17} /> Criar Álbum
            </button>
          </header>

          {error && <p className="photo-feedback error" role="alert">{error}</p>}
          {notice && <p className="photo-feedback success" role="status">{notice}</p>}
          {favoriteError && <p className="photo-feedback error" role="alert">{favoriteError}</p>}

          <div className="photo-albums-grid">
            {albums.map((album) => {
              const cover = albumCovers[album.id] || album.cover;
              return (
                <div className="photo-album-card-wrap" key={album.id}>
                  <button
                    className="photo-album-card"
                    type="button"
                    onClick={() => {
                      setSelectedAlbumId(album.id);
                      setError('');
                      setNotice('');
                    }}
                  >
                    <span
                      className={`photo-album-cover${cover ? '' : ' empty'}`}
                      style={cover ? { backgroundImage: `linear-gradient(180deg, transparent 55%, #17233833), url("${cover}")` } : undefined}
                      aria-hidden="true"
                    >
                      {!cover && <Icon name="image" size={34} />}
                    </span>
                    <span className="photo-album-info">
                      <strong>{album.title}</strong>
                      <span>{album.photoCount} {album.photoCount === 1 ? 'foto' : 'fotos'}</span>
                    </span>
                  </button>
                  <FavoriteToggle
                    className="photo-album-favorite"
                    item={{
                      type: 'photo',
                      id: album.id,
                      title: album.title,
                      subtitle: `${album.photoCount} ${album.photoCount === 1 ? 'foto' : 'fotos'}`,
                    }}
                    favorites={favorites}
                    onToggle={toggleFavorite}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}

      {isCreateOpen && (
        <div className="album-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setIsCreateOpen(false);
        }}>
          <section className="album-modal album-create-modal" role="dialog" aria-modal="true" aria-labelledby="create-album-title">
            <header className="album-modal-header">
              <h2 id="create-album-title">Criar álbum</h2>
              <button type="button" className="album-close-button" aria-label="Fechar" onClick={() => setIsCreateOpen(false)}>×</button>
            </header>
            <form onSubmit={createAlbum}>
              <label className="album-form-field">
                Nome do álbum
                <input
                  autoFocus
                  maxLength={60}
                  placeholder="Ex.: Férias de verão"
                  value={albumName}
                  onChange={(event) => setAlbumName(event.target.value)}
                  required
                />
              </label>
              <div className="album-modal-actions">
                <button type="button" className="secondary-button" onClick={() => setIsCreateOpen(false)}>Cancelar</button>
                <button type="submit" className="create-album-button" disabled={!albumName.trim()}>Criar álbum</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
