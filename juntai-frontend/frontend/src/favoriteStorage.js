import { useEffect, useState } from 'react';
import { readAccountStorage, writeAccountStorage } from './accountStorage';

const favoritesStorageKey = 'juntai:favorites';
const favoritesChangedEvent = 'juntai:favorites-changed';
const favoriteTypes = ['community', 'friend', 'music', 'photo'];

function isFavoriteItem(value) {
  return value
    && favoriteTypes.includes(value.type)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.subtitle === 'string';
}

function readFavoriteState() {
  try {
    const storedFavorites = readAccountStorage(favoritesStorageKey);
    if (storedFavorites === null) return { items: [], error: '' };

    const items = JSON.parse(storedFavorites);
    if (!Array.isArray(items) || items.some((item) => !isFavoriteItem(item))) {
      throw new Error('A lista de favoritos salva está inválida.');
    }
    return { items, error: '' };
  } catch (loadError) {
    return {
      items: [],
      error: loadError instanceof Error ? loadError.message : 'Não foi possível carregar os favoritos.',
    };
  }
}

export function hasFavorite(items, type, id) {
  return items.some((item) => item.type === type && item.id === id);
}

export function useFavorites() {
  const [favoriteState, setFavoriteState] = useState(readFavoriteState);

  useEffect(() => {
    const refreshFavorites = () => setFavoriteState(readFavoriteState());
    window.addEventListener(favoritesChangedEvent, refreshFavorites);
    window.addEventListener('storage', refreshFavorites);
    return () => {
      window.removeEventListener(favoritesChangedEvent, refreshFavorites);
      window.removeEventListener('storage', refreshFavorites);
    };
  }, []);

  const toggleFavorite = (item) => {
    if (!isFavoriteItem(item)) {
      setFavoriteState((current) => ({ ...current, error: 'Não foi possível salvar este item nos favoritos.' }));
      return;
    }

    const currentState = readFavoriteState();
    if (currentState.error) {
      setFavoriteState(currentState);
      return;
    }

    const isSaved = hasFavorite(currentState.items, item.type, item.id);
    const updatedItems = isSaved
      ? currentState.items.filter((favorite) => !(favorite.type === item.type && favorite.id === item.id))
      : [...currentState.items, item];

    try {
      writeAccountStorage(favoritesStorageKey, JSON.stringify(updatedItems));
      setFavoriteState({ items: updatedItems, error: '' });
      window.dispatchEvent(new Event(favoritesChangedEvent));
    } catch (saveError) {
      setFavoriteState({
        items: currentState.items,
        error: saveError instanceof Error ? saveError.message : 'Não foi possível atualizar os favoritos.',
      });
    }
  };

  return { favorites: favoriteState.items, error: favoriteState.error, toggleFavorite };
}
