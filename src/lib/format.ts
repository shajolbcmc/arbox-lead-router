export function formatDate(value: Date | string | null | undefined) {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

export function truncate(value: string | null | undefined, length = 80) {
  if (!value) return '-';
  return value.length > length ? `${value.slice(0, length)}…` : value;
}
