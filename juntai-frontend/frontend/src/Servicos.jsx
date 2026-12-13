import { useState } from 'react';
import Icon from './Icon';
import { readPreferences, savePreferences } from './preferences';

const fontSizeOptions = [
  { value: 'small', label: 'Pequena' },
  { value: 'medium', label: 'Média' },
  { value: 'large', label: 'Grande' },
];

export default function Servicos({ user, onDeleteAccount }) {
  const [initialState] = useState(readPreferences);
  const [preferences, setPreferences] = useState(initialState.preferences);
  const [settingsError, setSettingsError] = useState(initialState.error);
  const [notice, setNotice] = useState('');
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const updatePreference = (update) => {
    const updatedPreferences = { ...preferences, ...update };
    setNotice('');
    setSettingsError('');
    try {
      savePreferences(updatedPreferences);
      setPreferences(updatedPreferences);
      setNotice('Preferências salvas neste navegador.');
    } catch (saveError) {
      setSettingsError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar as preferências.');
    }
  };

  const closeDeleteDialog = () => {
    setIsDeleteOpen(false);
    setDeletePhrase('');
    setDeleteError('');
  };

  const handleAccountDeletion = (event) => {
    event.preventDefault();
    if (deletePhrase.trim().toLocaleUpperCase('pt-BR') !== 'EXCLUIR') {
      setDeleteError('Digite EXCLUIR para confirmar a ação.');
      return;
    }

    if (typeof onDeleteAccount !== 'function') {
      setDeleteError('A exclusão da conta não está disponível nesta sessão.');
      return;
    }

    setDeleteError('');
    try {
      onDeleteAccount();
    } catch (deletionError) {
      setDeleteError(deletionError instanceof Error ? deletionError.message : 'Não foi possível excluir a conta.');
    }
  };

  return (
    <section className="settings-page">
      <header className="settings-heading">
        <div>
          <h1><Icon name="sliders" size={22} /> Configurações</h1>
          <p>Personalize a aparência e gerencie sua conta Juntai.</p>
        </div>
      </header>

      {settingsError && <p className="settings-feedback error" role="alert">{settingsError}</p>}
      {notice && <p className="settings-feedback success" role="status">{notice}</p>}

      <div className="settings-layout">
        <div className="settings-main-column">
          <section className="settings-panel" aria-labelledby="appearance-title">
            <div className="settings-panel-heading">
              <span className="settings-heading-icon"><Icon name="sparkles" size={19} /></span>
              <div>
                <h2 id="appearance-title">Aparência</h2>
                <p>Escolha como o Juntai deve aparecer para você.</p>
              </div>
            </div>

            <div className="settings-control-group">
              <div className="settings-control-copy">
                <h3>Tema</h3>
                <p>Altere entre o modo claro e o modo escuro.</p>
              </div>
              <div className="theme-choice-group" role="group" aria-label="Tema da interface">
                <button
                  className={`theme-choice${preferences.theme === 'light' ? ' selected' : ''}`}
                  type="button"
                  aria-pressed={preferences.theme === 'light'}
                  onClick={() => updatePreference({ theme: 'light' })}
                >
                  <span className="theme-preview theme-preview-light" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span><strong>Claro</strong><small>Fundo claro</small></span>
                </button>
                <button
                  className={`theme-choice${preferences.theme === 'dark' ? ' selected' : ''}`}
                  type="button"
                  aria-pressed={preferences.theme === 'dark'}
                  onClick={() => updatePreference({ theme: 'dark' })}
                >
                  <span className="theme-preview theme-preview-dark" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span><strong>Escuro</strong><small>Fundo escuro</small></span>
                </button>
              </div>
            </div>

            <div className="settings-control-group font-size-control">
              <div className="settings-control-copy">
                <h3>Tamanho da fonte</h3>
                <p>Ajusta os textos e os controles para facilitar a leitura.</p>
              </div>
              <label className="settings-select-label" htmlFor="font-size-setting">
                <span className="visually-hidden">Tamanho da fonte</span>
                <select
                  id="font-size-setting"
                  value={preferences.fontSize}
                  onChange={(event) => updatePreference({ fontSize: event.target.value })}
                >
                  {fontSizeOptions.map((option) => (
                    <option value={option.value} key={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="settings-control-group motion-control">
              <div className="settings-control-copy">
                <h3>Reduzir animações</h3>
                <p>Desative movimentos e transições da interface.</p>
              </div>
              <label className="settings-switch">
                <input
                  type="checkbox"
                  checked={preferences.reduceMotion}
                  onChange={(event) => updatePreference({ reduceMotion: event.target.checked })}
                  aria-label="Reduzir animações"
                />
                <span aria-hidden="true" />
              </label>
            </div>
          </section>

          <section className="settings-panel account-settings-panel" id="conta" aria-labelledby="account-settings-title">
            <div className="settings-panel-heading">
              <span className="settings-heading-icon"><Icon name="profile" size={19} /></span>
              <div>
                <h2 id="account-settings-title">Dados da conta</h2>
                <p>Estas são as informações da conta conectada neste navegador.</p>
              </div>
            </div>
            <dl className="account-details-list">
              <div><dt>Nome</dt><dd>{user?.name || 'Não informado'}</dd></div>
              <div><dt>E-mail</dt><dd>{user?.email || 'Não informado'}</dd></div>
              <div><dt>Número de RA</dt><dd>{user?.ra || 'Não informado'}</dd></div>
            </dl>
            <div className="settings-danger-zone">
              <div>
                <h3>Excluir conta</h3>
                <p>Remova seu cadastro local e encerre a sessão. Essa ação não pode ser desfeita.</p>
              </div>
              <button className="settings-danger-button" type="button" onClick={() => setIsDeleteOpen(true)}>
                Excluir minha conta
              </button>
            </div>
          </section>
        </div>

        <aside className="settings-side-column" aria-label="Informações das configurações">
          <section className="settings-panel settings-info-panel">
            <h2>Suas preferências</h2>
            <p>As alterações são aplicadas imediatamente e salvas somente neste navegador.</p>
            <div className="settings-current-values">
              <span>Tema <strong>{preferences.theme === 'dark' ? 'Escuro' : 'Claro'}</strong></span>
              <span>Fonte <strong>{fontSizeOptions.find((option) => option.value === preferences.fontSize)?.label}</strong></span>
              <span>Animações <strong>{preferences.reduceMotion ? 'Reduzidas' : 'Ativadas'}</strong></span>
            </div>
          </section>
          <section className="settings-panel settings-info-panel">
            <h2>Privacidade e dados</h2>
            <p>Esta versão do Juntai mantém o cadastro e as preferências localmente. Não há servidor conectado para sincronizar esses dados.</p>
          </section>
        </aside>
      </div>

      {isDeleteOpen && (
        <div className="settings-modal-backdrop">
          <section className="settings-delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
            <header className="settings-modal-heading">
              <span className="settings-delete-icon"><Icon name="profile" size={20} /></span>
              <button className="settings-modal-close" type="button" aria-label="Fechar" onClick={closeDeleteDialog}>×</button>
              <h2 id="delete-account-title">Excluir sua conta?</h2>
              <p>Esta ação apagará o cadastro usado para entrar neste navegador e encerrará sua sessão. Ela não pode ser desfeita.</p>
            </header>
            <p className="settings-delete-note">
              Fotos e músicas salvas localmente não estão vinculadas a contas neste protótipo e serão mantidas.
            </p>
            <form onSubmit={handleAccountDeletion}>
              <label className="settings-delete-confirmation">
                Digite <strong>EXCLUIR</strong> para confirmar
                <input
                  autoComplete="off"
                  value={deletePhrase}
                  onChange={(event) => {
                    setDeletePhrase(event.target.value);
                    setDeleteError('');
                  }}
                  aria-label="Digite EXCLUIR para confirmar"
                />
              </label>
              {deleteError && <p className="settings-feedback error" role="alert">{deleteError}</p>}
              <div className="settings-modal-actions">
                <button className="settings-cancel-button" type="button" onClick={closeDeleteDialog}>Cancelar</button>
                <button
                  className="settings-danger-button"
                  type="submit"
                  disabled={deletePhrase.trim().toLocaleUpperCase('pt-BR') !== 'EXCLUIR'}
                >
                  Excluir conta
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
