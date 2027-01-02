/** The line under "More settings" while it's closed: what differs from the defaults. */
import { resolveMargins } from './margins';
import { hasRestrictions, type MergeState } from './state';

/** What the visitor typed in the fields that live only in the page, not in the state. */
export interface TypedMeta {
  readonly title: string;
  readonly author: string;
}

const NUMBERS = {
  'bottom-center': 'page numbers',
  'bottom-right': 'page numbers at the bottom right',
  'top-right': 'page numbers at the top right',
} as const;

/** Long typed values are cut, so the line stays short. */
const quote = (text: string): string => {
  const trimmed = text.trim();
  return `“${trimmed.length > 24 ? `${trimmed.slice(0, 23)}…` : trimmed}”`;
};

function marginPart({ margins }: MergeState): string | null {
  if (margins.mode === null) return null;
  if (!resolveMargins(margins).ok) return 'a margin to check';
  const width = margins.each ? null : `${margins.all.trim().replace(',', '.')} mm`;
  if (margins.mode === 'add') return width ? `${width} white margin` : 'white margins';
  return width ? `${width} trimmed off the edges` : 'edges trimmed';
}

export function settingsSummary(state: MergeState, typed: TypedMeta): string {
  const parts = [
    state.pageSize === 'a4' ? 'A4 pages' : state.pageSize === 'letter' ? 'Letter pages' : null,
    marginPart(state),
    state.pageNumbers ? NUMBERS[state.pageNumbers] : null,
    state.watermark && state.watermarkText.trim()
      ? `watermark ${quote(state.watermarkText)}`
      : null,
    state.flatten ? 'forms and notes flattened' : null,
    state.protect && state.password ? 'password' : null,
    hasRestrictions(state)
      ? state.removeRestrictions
        ? 'restrictions removed'
        : 'restrictions kept'
      : null,
    typed.title.trim() ? `title ${quote(typed.title)}` : null,
    typed.author.trim() ? `author ${quote(typed.author)}` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return 'None: pages stay as they are.';
  const line = parts.join(' · ');
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}`;
}
