import { getCurrentAccountId, readAccountStorage, writeAccountStorage } from './accountStorage';

const preferencesStorageKey = 'juntai:preferences';
const defaultPreferences = {
  theme: 'light',
  fontSize: 'medium',
  reduceMotion: false,
};

function isPreferences(value) {
  return value
    && (value.theme === 'light' || value.theme === 'dark')
    && ['small', 'medium', 'large'].includes(value.fontSize)
    && typeof value.reduceMotion === 'boolean';
}

export function readPreferences(accountId) {
  const resolvedAccountId = accountId || getCurrentAccountId();
  if (!resolvedAccountId) return { preferences: defaultPreferences, error: '' };

  const storedPreferences = readAccountStorage(preferencesStorageKey, resolvedAccountId);
  if (storedPreferences === null) return { preferences: defaultPreferences, error: '' };

  let preferences;
  try {
    preferences = JSON.parse(storedPreferences);
  } catch {
    return {
      preferences: defaultPreferences,
      error: 'As preferências salvas estão inválidas. Os valores padrão foram carregados.',
    };
  }

  if (!isPreferences(preferences)) {
    return {
      preferences: defaultPreferences,
      error: 'As preferências salvas estão inválidas. Os valores padrão foram carregados.',
    };
  }

  return { preferences, error: '' };
}

export function applyPreferences(preferences) {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.dataset.fontSize = preferences.fontSize;
  root.dataset.reduceMotion = String(preferences.reduceMotion);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute('content', preferences.theme === 'dark' ? '#111923' : '#f1f3f6');
}

export function savePreferences(preferences) {
  if (!isPreferences(preferences)) {
    throw new Error('As preferências selecionadas são inválidas.');
  }

  writeAccountStorage(preferencesStorageKey, JSON.stringify(preferences));
  applyPreferences(preferences);
}
