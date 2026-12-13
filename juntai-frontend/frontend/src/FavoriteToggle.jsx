import Icon from './Icon';
import { hasFavorite } from './favoriteStorage';

export default function FavoriteToggle({ item, favorites, onToggle, className = '' }) {
  const isSaved = hasFavorite(favorites, item.type, item.id);
  const action = isSaved ? 'Remover' : 'Salvar';
  const label = `${action} ${item.title} ${isSaved ? 'dos' : 'nos'} favoritos`;

  return (
    <button
      className={`favorite-toggle${isSaved ? ' saved' : ''}${className ? ` ${className}` : ''}`}
      type="button"
      aria-label={label}
      aria-pressed={isSaved}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(item);
      }}
    >
      <Icon name="bookmark" size={17} />
    </button>
  );
}
