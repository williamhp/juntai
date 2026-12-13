import { useState } from 'react';
import Icon from './Icon';

function getInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase('pt-BR')
    : (words[0]?.[0] || 'U').toLocaleUpperCase('pt-BR');
}

function getFormValues(user) {
  return {
    name: user?.name || '',
    email: user?.email || '',
    ra: user?.ra || '',
  };
}

async function optimizeProfilePhoto(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('Selecione uma imagem JPG, PNG, WebP ou GIF.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('A imagem deve ter no máximo 10 MB.');
  }

  const imageUrl = URL.createObjectURL(file);
  let image;
  try {
    image = await new Promise((resolve, reject) => {
      const loadedImage = new Image();
      loadedImage.onload = () => resolve(loadedImage);
      loadedImage.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
      loadedImage.src = imageUrl;
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }

  const maxDimension = 512;
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível processar esta imagem.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const optimizedBlob = await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível otimizar esta imagem.'));
    }, 'image/jpeg', 0.82);
  });

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Não foi possível ler a imagem processada.'));
    };
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem processada.'));
    reader.readAsDataURL(optimizedBlob);
  });
}

export default function Perfil({ user, onUpdateUser, onUpdatePhoto }) {
  const [form, setForm] = useState(() => getFormValues(user));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
    setNotice('');
  };

  const saveProfile = (event) => {
    event.preventDefault();
    if (typeof onUpdateUser !== 'function') {
      setError('A atualização do perfil não está disponível nesta sessão.');
      return;
    }

    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const updatedUser = onUpdateUser(form);
      setForm(getFormValues(updatedUser));
      setNotice('Seus dados foram atualizados.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível atualizar o perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  const updatePhoto = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (typeof onUpdatePhoto !== 'function') {
      setPhotoError('A atualização da foto não está disponível nesta sessão.');
      setPhotoNotice('');
      return;
    }

    setIsSavingPhoto(true);
    setPhotoError('');
    setPhotoNotice('');
    try {
      const photoData = await optimizeProfilePhoto(file);
      onUpdatePhoto(photoData);
      setPhotoNotice('Foto de perfil atualizada.');
    } catch (photoSaveError) {
      setPhotoError(photoSaveError instanceof Error ? photoSaveError.message : 'Não foi possível atualizar a foto.');
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const removePhoto = () => {
    if (typeof onUpdatePhoto !== 'function') {
      setPhotoError('A atualização da foto não está disponível nesta sessão.');
      setPhotoNotice('');
      return;
    }

    setPhotoError('');
    setPhotoNotice('');
    setIsSavingPhoto(true);
    try {
      onUpdatePhoto(null);
      setPhotoNotice('Foto de perfil removida.');
    } catch (photoSaveError) {
      setPhotoError(photoSaveError instanceof Error ? photoSaveError.message : 'Não foi possível remover a foto.');
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const initials = getInitials(user?.name);

  return (
    <section className="profile-page">
      <header className="profile-cover">
        <div className="profile-identity">
          <span className="profile-avatar" aria-hidden="true">
            {user?.profilePhoto ? <img src={user.profilePhoto} alt="" /> : initials}
          </span>
          <div className="profile-identity-copy">
            <h1>{user?.name || 'Seu perfil'}</h1>
            <p>{user?.email || 'Atualize seus dados da conta'}</p>
            <div className="profile-photo-actions">
              <label className={`profile-photo-button${isSavingPhoto ? ' disabled' : ''}`}>
                <Icon name="image" size={15} />
                {isSavingPhoto ? 'Salvando...' : user?.profilePhoto ? 'Alterar foto' : 'Adicionar foto'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  aria-label={user?.profilePhoto ? 'Alterar foto do perfil' : 'Adicionar foto ao perfil'}
                  disabled={isSavingPhoto}
                  onChange={updatePhoto}
                />
              </label>
              {user?.profilePhoto && (
                <button
                  className="profile-photo-delete"
                  type="button"
                  disabled={isSavingPhoto}
                  onClick={removePhoto}
                >
                  Excluir foto
                </button>
              )}
            </div>
            {photoError && <p className="profile-photo-feedback error" role="alert">{photoError}</p>}
            {photoNotice && <p className="profile-photo-feedback success" role="status">{photoNotice}</p>}
          </div>
        </div>
      </header>

      <div className="profile-content">
        <form className="surface-card profile-edit-card" onSubmit={saveProfile}>
          <div className="profile-section-heading">
            <span className="profile-section-icon"><Icon name="profile" size={19} /></span>
            <div>
              <h2>Dados do perfil</h2>
              <p>Atualize as informações usadas na sua conta Juntai.</p>
            </div>
          </div>

          {error && <p className="profile-feedback error" role="alert">{error}</p>}
          {notice && <p className="profile-feedback success" role="status">{notice}</p>}

          <label className="profile-field">
            Nome completo
            <input
              type="text"
              name="name"
              autoComplete="name"
              value={form.name}
              onChange={updateField}
              maxLength={100}
              required
            />
          </label>
          <label className="profile-field">
            E-mail
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={form.email}
              onChange={updateField}
              maxLength={254}
              required
            />
          </label>
          <label className="profile-field">
            Número de RA
            <input
              type="text"
              name="ra"
              autoComplete="username"
              value={form.ra}
              onChange={updateField}
              maxLength={20}
              required
            />
          </label>

          <div className="profile-form-footer">
            <p>A alteração do e-mail atualiza seu acesso e mantém suas conversas vinculadas à conta.</p>
            <button className="primary-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>

        <aside className="surface-card profile-account-summary">
          <h2>Conta conectada</h2>
          <p>Esses dados são salvos localmente neste navegador.</p>
          <dl>
            <div><dt>Nome</dt><dd>{user?.name || 'Não informado'}</dd></div>
            <div><dt>E-mail</dt><dd>{user?.email || 'Não informado'}</dd></div>
            <div><dt>RA</dt><dd>{user?.ra || 'Não informado'}</dd></div>
          </dl>
        </aside>
      </div>
    </section>
  );
}
