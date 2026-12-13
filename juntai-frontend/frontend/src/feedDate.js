export function formatPublicationDate(createdAt) {
  const date = new Date(createdAt || '');
  if (Number.isNaN(date.getTime())) return 'Data de publicação indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
