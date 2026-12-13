import { useEffect, useState } from 'react';
import { readAccountStorage, writeAccountStorage } from './accountStorage';
import { getAccountPresenceCredentials } from './auth';
import { publishGlobalNotification } from './accountApi';
import Icon from './Icon';
import { deleteVideoFile, getVideoFile, saveVideoFile } from './videoStorage';

const videosStorageKey = 'juntai:videos';

function getVideoTitle(fileName) {
  return fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

function isVideoList(value) {
  return Array.isArray(value) && value.every((video) => (
    video
    && typeof video.id === 'string'
    && typeof video.title === 'string'
    && typeof video.description === 'string'
    && typeof video.fileId === 'string'
    && typeof video.fileName === 'string'
  ));
}

function loadVideos() {
  try {
    const storedVideos = readAccountStorage(videosStorageKey);
    if (storedVideos === null) return { videos: [], error: '' };

    const videos = JSON.parse(storedVideos);
    if (!isVideoList(videos)) throw new Error('A lista de vídeos salva está inválida.');
    return { videos, error: '' };
  } catch (loadError) {
    return {
      videos: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar seus vídeos.',
    };
  }
}

function createVideoId() {
  return globalThis.crypto?.randomUUID?.() || `video-${Date.now()}-${Math.random()}`;
}

function VideoCard({ video, onEdit, onDelete }) {
  const [source, setSource] = useState({ fileId: null, url: '', error: '' });
  const currentSource = source.fileId === video.fileId ? source : null;

  useEffect(() => {
    let cancelled = false;
    let videoUrl = '';

    getVideoFile(video.fileId)
      .then((file) => {
        if (!file) throw new Error('O arquivo deste vídeo não foi encontrado.');
        videoUrl = URL.createObjectURL(file);
        if (cancelled) {
          URL.revokeObjectURL(videoUrl);
          return;
        }
        setSource({ fileId: video.fileId, url: videoUrl, error: '' });
      })
      .catch((loadError) => {
        if (!cancelled) {
          setSource({
            fileId: video.fileId,
            url: '',
            error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar o vídeo.',
          });
        }
      });

    return () => {
      cancelled = true;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [video.fileId]);

  return (
    <article className="video-card">
      {currentSource?.url ? (
        <video
          className="video-player"
          src={currentSource.url}
          controls
          playsInline
          preload="metadata"
          aria-label={`Reproduzir ${video.title}`}
        />
      ) : (
        <div className="video-player-placeholder" role={currentSource?.error ? 'alert' : 'status'}>
          {currentSource?.error || 'Carregando vídeo...'}
        </div>
      )}
      <div className="video-card-details">
        <h2>{video.title}</h2>
        <p className="video-file-name">{video.fileName}</p>
        {video.description && <p className="video-description">{video.description}</p>}
        <div className="video-card-actions">
          <button type="button" className="video-edit-button" onClick={() => onEdit(video)}>
            <Icon name="sliders" size={15} /> Alterar
          </button>
          <button type="button" className="video-delete-button" onClick={() => onDelete(video)}>
            <Icon name="trash" size={15} /> Excluir
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Videos({ user }) {
  const [initialState] = useState(loadVideos);
  const [videos, setVideos] = useState(initialState.videos);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', file: null });
  const [error, setError] = useState(initialState.error);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const persistVideos = (updatedVideos) => {
    writeAccountStorage(videosStorageKey, JSON.stringify(updatedVideos));
    setVideos(updatedVideos);
  };

  const openAddEditor = () => {
    setEditingVideo(null);
    setForm({ title: '', description: '', file: null });
    setFormError('');
    setError('');
    setNotice('');
    setIsEditorOpen(true);
  };

  const openEditEditor = (video) => {
    setEditingVideo(video);
    setForm({ title: video.title, description: video.description, file: null });
    setFormError('');
    setError('');
    setNotice('');
    setIsEditorOpen(true);
  };

  const saveVideo = async (event) => {
    event.preventDefault();
    const title = form.title.trim() || (form.file ? getVideoTitle(form.file.name) : '');
    const description = form.description.trim();
    if (!title) {
      setFormError('Informe o título do vídeo.');
      return;
    }
    if (!editingVideo && !form.file) {
      setFormError('Selecione um arquivo de vídeo.');
      return;
    }
    setFormError('');
    setError('');
    setNotice('');
    setIsSaving(true);
    const videoId = editingVideo?.id || createVideoId();
    const newFileId = form.file ? createVideoId() : editingVideo?.fileId;
    let newFileSaved = false;

    try {
      if (form.file) {
        await saveVideoFile(newFileId, form.file);
        newFileSaved = true;
      }

      const updatedVideo = {
        id: videoId,
        title,
        description,
        fileId: newFileId,
        fileName: form.file?.name || editingVideo?.fileName || '',
      };
      const updatedVideos = editingVideo
        ? videos.map((video) => (video.id === editingVideo.id ? updatedVideo : video))
        : [updatedVideo, ...videos];

      try {
        persistVideos(updatedVideos);
      } catch (saveError) {
        if (newFileSaved) {
          try {
            await deleteVideoFile(newFileId);
          } catch (cleanupError) {
            throw new Error(`Não foi possível salvar os dados nem remover o arquivo temporário: ${cleanupError.message}`);
          }
        }
        throw saveError;
      }

      setIsEditorOpen(false);
      setNotice(editingVideo ? `"${title}" foi atualizado.` : `"${title}" foi adicionado.`);
      if (!editingVideo) {
        try {
          const credentials = getAccountPresenceCredentials(user?.email);
          await publishGlobalNotification(credentials, {
            type: 'video',
            title: 'Novo vídeo na biblioteca',
            message: `${user?.name || 'Um amigo'} adicionou "${title}" à biblioteca pessoal de vídeos. O arquivo fica no dispositivo de quem publicou.`,
            path: '/videos',
          });
        } catch (notificationError) {
          setError(`Vídeo adicionado, mas não foi possível notificar seus amigos: ${notificationError instanceof Error ? notificationError.message : 'erro desconhecido.'}`);
        }
      }

      if (form.file && editingVideo?.fileId) {
        try {
          await deleteVideoFile(editingVideo.fileId);
        } catch (cleanupError) {
          setError(`O vídeo foi atualizado, mas o arquivo anterior não pôde ser removido: ${cleanupError.message}`);
        }
      }
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o vídeo.');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteVideo = async () => {
    if (!deleteCandidate) return;

    const videoToDelete = deleteCandidate;
    setError('');
    setNotice('');
    setIsDeleting(true);
    try {
      persistVideos(videos.filter((video) => video.id !== videoToDelete.id));
      setDeleteCandidate(null);
      try {
        await deleteVideoFile(videoToDelete.fileId);
      } catch (cleanupError) {
        setError(`O vídeo saiu da lista, mas o arquivo não pôde ser apagado: ${cleanupError.message}`);
        return;
      }
      setNotice(`"${videoToDelete.title}" foi excluído.`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o vídeo.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section className="video-page">
      <header className="music-heading video-heading">
        <div>
          <h1><Icon name="video" size={22} /> Meus Vídeos</h1>
          <p>Adicione vídeos, edite suas informações ou remova-os da biblioteca.</p>
        </div>
        <button className="add-music-button" type="button" onClick={openAddEditor}>
          <Icon name="plus" size={17} /> Adicionar vídeo
        </button>
      </header>

      {error && <p className="video-feedback error" role="alert">{error}</p>}
      {notice && <p className="video-feedback success" role="status">{notice}</p>}

      {videos.length ? (
        <div className="video-grid" aria-label="Meus vídeos">
          {videos.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              onEdit={openEditEditor}
              onDelete={setDeleteCandidate}
            />
          ))}
        </div>
      ) : (
        <div className="video-empty-state">
          <Icon name="video" size={28} />
          <h2>Sua biblioteca de vídeos está vazia</h2>
          <p>Adicione um vídeo para reproduzi-lo e gerenciar suas informações nesta página.</p>
        </div>
      )}

      {isEditorOpen && (
        <div className="music-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSaving) setIsEditorOpen(false);
        }}>
          <section className="music-modal" role="dialog" aria-modal="true" aria-labelledby="video-editor-title">
            <header className="music-modal-header">
              <h2 id="video-editor-title">{editingVideo ? 'Alterar vídeo' : 'Adicionar vídeo'}</h2>
              <button type="button" aria-label="Fechar" disabled={isSaving} onClick={() => setIsEditorOpen(false)}>×</button>
            </header>
            <form onSubmit={saveVideo}>
              <label className="music-form-field">
                Título
                <input
                  autoFocus
                  maxLength={100}
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  required
                />
              </label>
              <label className="music-form-field">
                Descrição
                <textarea
                  className="video-description-input"
                  maxLength={500}
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                />
              </label>
              <label className="music-form-field">
                {editingVideo ? 'Substituir arquivo (opcional)' : 'Arquivo de vídeo'}
                <input
                  type="file"
                  required={!editingVideo}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] || null;
                    event.currentTarget.value = '';
                    setForm((current) => ({
                      ...current,
                      file,
                      title: current.title.trim() || (file ? getVideoTitle(file.name) : current.title),
                    }));
                    setFormError('');
                  }}
                />
              </label>
              <p className="music-form-help">
                {editingVideo
                  ? `Arquivo atual: ${editingVideo.fileName}. Qualquer formato pode ser armazenado; a reprodução depende do navegador.`
                  : 'Qualquer formato pode ser armazenado. A reprodução depende do navegador e o arquivo fica salvo somente neste navegador.'}
              </p>
              {formError && <p className="video-feedback error" role="alert">{formError}</p>}
              <div className="music-modal-actions">
                <button className="music-cancel-button" type="button" disabled={isSaving} onClick={() => setIsEditorOpen(false)}>Cancelar</button>
                <button className="add-music-button" type="submit" disabled={isSaving}>
                  {isSaving ? 'Salvando...' : editingVideo ? 'Salvar alterações' : 'Adicionar vídeo'}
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
          <section className="music-modal" role="dialog" aria-modal="true" aria-labelledby="delete-video-title">
            <header className="music-modal-header">
              <h2 id="delete-video-title">Excluir vídeo?</h2>
              <button type="button" aria-label="Fechar" disabled={isDeleting} onClick={() => setDeleteCandidate(null)}>×</button>
            </header>
            <p className="delete-music-copy">Deseja remover “{deleteCandidate.title}” da sua biblioteca?</p>
            <div className="music-modal-actions">
              <button className="music-cancel-button" type="button" disabled={isDeleting} onClick={() => setDeleteCandidate(null)}>Cancelar</button>
              <button className="delete-confirm-button" type="button" disabled={isDeleting} onClick={confirmDeleteVideo}>
                {isDeleting ? 'Excluindo...' : 'Excluir vídeo'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
