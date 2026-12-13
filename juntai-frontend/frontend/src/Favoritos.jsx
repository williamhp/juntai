import { useState } from 'react';
import { Link } from 'react-router-dom';
import FavoriteToggle from './FavoriteToggle';
import Icon from './Icon';
import { useFavorites } from './favoriteStorage';

const categories = [
  { id: 'all', label: 'Todos', icon: 'bookmark' },
  { id: 'community', label: 'Comunidades', icon: 'community' },
  { id: 'friend', label: 'Amigos', icon: 'users' },
  { id: 'music', label: 'Músicas', icon: 'music' },
  { id: 'photo', label: 'Fotos', icon: 'image' },
];

const pageByType = {
  community: '/comunidades',
  friend: '/amigos',
  music: '/musicas',
  photo: '/fotos',
};

const labelByType = {
  community: 'Comunidade',
  friend: 'Amigo',
  music: 'Música',
  photo: 'Álbum de fotos',
};

export default function Favoritos() {
  const { favorites, error, toggleFavorite } = useFavorites();
  const [activeCategory, setActiveCategory] = useState('all');

  const visibleFavorites = activeCategory === 'all'
    ? favorites
    : favorites.filter((favorite) => favorite.type === activeCategory);

  return (
    <section className="favorites-page">
      <header className="favorites-heading">
        <div>
          <h1><Icon name="bookmark" size={22} /> Meus Favoritos <span>{favorites.length}</span></h1>
          <p>Guarde amigos, comunidades, músicas e álbuns para encontrar depois.</p>
        </div>
      </header>

      {error && <p className="favorites-feedback" role="alert">{error}</p>}

      <nav className="favorites-tabs" role="tablist" aria-label="Filtrar favoritos">
        {categories.map((category) => {
          const count = category.id === 'all'
            ? favorites.length
            : favorites.filter((favorite) => favorite.type === category.id).length;
          const isSelected = activeCategory === category.id;
          return (
            <button
              className={`favorites-tab${isSelected ? ' selected' : ''}`}
              id={`favorites-tab-${category.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="favorites-panel"
              key={category.id}
              onClick={() => setActiveCategory(category.id)}
            >
              <Icon name={category.icon} size={16} />
              {category.label}
              <span>{count}</span>
            </button>
          );
        })}
      </nav>

      <section
        className="favorites-panel"
        id="favorites-panel"
        role="tabpanel"
        aria-labelledby={`favorites-tab-${activeCategory}`}
      >
        {visibleFavorites.length ? (
          <div className="favorites-list">
            {visibleFavorites.map((favorite) => (
              <article className="favorite-item" key={`${favorite.type}:${favorite.id}`}>
                <span className={`favorite-item-icon favorite-item-icon-${favorite.type}`} aria-hidden="true">
                  <Icon
                    name={categories.find((category) => category.id === favorite.type)?.icon || 'bookmark'}
                    size={19}
                  />
                </span>
                <div className="favorite-item-copy">
                  <span className="favorite-item-type">{labelByType[favorite.type]}</span>
                  <Link to={pageByType[favorite.type]}>{favorite.title}</Link>
                  {favorite.subtitle && <span className="favorite-item-subtitle">{favorite.subtitle}</span>}
                </div>
                <FavoriteToggle item={favorite} favorites={favorites} onToggle={toggleFavorite} />
              </article>
            ))}
          </div>
        ) : (
          <div className="favorites-empty-state">
            <span className="favorites-empty-icon"><Icon name="bookmark" size={22} /></span>
            <h2>{activeCategory === 'all' ? 'Sua lista está vazia' : `Nenhum item em ${categories.find((category) => category.id === activeCategory)?.label}`}</h2>
            <p>Use o marcador nas páginas para salvar itens aqui.</p>
            <div className="favorites-discovery-links">
              <Link to="/comunidades">Comunidades</Link>
              <Link to="/amigos">Amigos</Link>
              <Link to="/musicas">Músicas</Link>
              <Link to="/fotos">Fotos</Link>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
