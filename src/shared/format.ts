const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** Human-readable byte size, e.g. `1536` → `"1.5 KB"`. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, '')} ${UNITS[unit]}`;
}

/** A file name without its last extension (`photo.jpg` → `photo`); may be empty (`.pdf`). */
export const stripExtension = (name: string): string => name.replace(/\.[^.]+$/, '');

/** `"1 page"` / `"3 pages"`. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
