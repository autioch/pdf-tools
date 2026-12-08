/** Which pages of a file go into the result. Pure: no DOM, unit-tested. */
import { formatPageRanges, parsePageRanges, pluralize, type PageRangeError } from '@shared';

export type PageMode = 'all' | 'only' | 'except';

export interface PageSelection {
  readonly mode: PageMode;
  /** What the user typed, kept as-is so the input never jumps while they type. */
  readonly text: string;
}

export const ALL_PAGES: PageSelection = { mode: 'all', text: '' };

export const isPageMode = (value: string): value is PageMode =>
  value === 'all' || value === 'only' || value === 'except';

export type ResolvedPages =
  | { readonly ok: true; readonly pages: readonly number[]; readonly hint: string }
  | { readonly ok: false; readonly tone: 'hint' | 'error'; readonly message: string };

const EXAMPLE = 'like 1–3, 7';

function errorText(error: PageRangeError, pageCount: number): string {
  switch (error.kind) {
    case 'empty':
      return `Type the pages you want, ${EXAMPLE}.`;
    case 'syntax':
      return `“${error.part}” isn’t a page number. Try something ${EXAMPLE}.`;
    case 'out-of-range':
      return error.page < 1
        ? 'Pages start at 1.'
        : `There’s no page ${error.page}: this file has ${pluralize(pageCount, 'page')}.`;
  }
}

const keeping = (pages: readonly number[], pageCount: number): string =>
  `Keeping ${pages.length} of ${pluralize(pageCount, 'page')}: ${formatPageRanges(pages)}`;

/** Turn a selection into 1-based pages in document order, with a line of text to show. */
export function resolvePages(selection: PageSelection, pageCount: number): ResolvedPages {
  const all = Array.from({ length: pageCount }, (_, index) => index + 1);
  if (selection.mode === 'all') return { ok: true, pages: all, hint: '' };

  const parsed = parsePageRanges(selection.text, pageCount);
  if (!parsed.ok && parsed.error.kind === 'empty') {
    // Nothing typed yet: a nudge, not an error. "All except nothing" is simply all pages.
    return selection.mode === 'except'
      ? { ok: true, pages: all, hint: `Type the pages to leave out, ${EXAMPLE}.` }
      : { ok: false, tone: 'hint', message: errorText(parsed.error, pageCount) };
  }
  if (!parsed.ok) return { ok: false, tone: 'error', message: errorText(parsed.error, pageCount) };

  if (selection.mode === 'only') {
    return { ok: true, pages: parsed.pages, hint: keeping(parsed.pages, pageCount) };
  }
  const excluded = new Set(parsed.pages);
  const pages = all.filter((page) => !excluded.has(page));
  return pages.length === 0
    ? {
        ok: false,
        tone: 'error',
        message: 'That leaves no pages. Keep at least one, or remove the file.',
      }
    : { ok: true, pages, hint: keeping(pages, pageCount) };
}
