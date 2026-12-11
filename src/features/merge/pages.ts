/** Which pages of a file go into the result. Pure: no DOM, unit-tested. */
import { BLANK, formatPageRanges, parsePageRanges, pluralize, type PageRangeError } from '@shared';

export type PageMode = 'all' | 'only' | 'except';

export interface PageSelection {
  readonly mode: PageMode;
  /** What the user typed, kept as-is so the input never jumps while they type. */
  readonly text: string;
  /** "Only these pages" in the order typed, repeats included, instead of document order. */
  readonly keepOrder?: boolean;
}

export const ALL_PAGES: PageSelection = { mode: 'all', text: '' };

export const isPageMode = (value: string): value is PageMode =>
  value === 'all' || value === 'only' || value === 'except';

export type ResolvedPages =
  | { readonly ok: true; readonly pages: readonly number[]; readonly hint: string }
  | { readonly ok: false; readonly tone: 'hint' | 'error'; readonly message: string };

const EXAMPLE = 'like 1–3, 7';

/** A sentence explaining why typed pages couldn’t be read. */
export function rangeErrorText(error: PageRangeError, pageCount: number): string {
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

const inOrder = (pages: readonly number[]): string =>
  `${pluralize(pages.length, 'page')}, in this order: ${formatPageRanges(pages)}`;

const typedOrder = (selection: PageSelection): boolean =>
  selection.mode === 'only' && selection.keepOrder === true;

const TYPED_EXAMPLE =
  'Type the pages in the order you want, like 3, 1–2, blank, 4. “blank” adds an empty page.';

/**
 * Turn a selection into 1-based pages in output order, with a line of text to show. In typed
 * order, the word `blank` adds an empty page, listed as {@link BLANK}.
 */
export function resolvePages(selection: PageSelection, pageCount: number): ResolvedPages {
  const all = Array.from({ length: pageCount }, (_, index) => index + 1);
  if (selection.mode === 'all') return { ok: true, pages: all, hint: '' };

  const typed = typedOrder(selection);
  const parsed = parsePageRanges(selection.text, pageCount, { keepOrder: typed, blank: true });
  if (!parsed.ok && parsed.error.kind === 'empty') {
    // Nothing typed yet: a nudge, not an error. "All except nothing" is simply all pages.
    if (selection.mode === 'except') {
      return { ok: true, pages: all, hint: `Type the pages to leave out, ${EXAMPLE}.` };
    }
    const message = typed ? TYPED_EXAMPLE : rangeErrorText(parsed.error, pageCount);
    return { ok: false, tone: 'hint', message };
  }
  if (!parsed.ok)
    return { ok: false, tone: 'error', message: rangeErrorText(parsed.error, pageCount) };
  if (!typed && parsed.pages.includes(BLANK)) {
    return {
      ok: false,
      tone: 'error',
      message: 'To add a blank page, choose “Only these pages” and “Keep the order I type”.',
    };
  }

  if (selection.mode === 'only') {
    const hint = typedOrder(selection) ? inOrder(parsed.pages) : keeping(parsed.pages, pageCount);
    return { ok: true, pages: parsed.pages, hint };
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

const allPages = (pageCount: number): number[] =>
  Array.from({ length: pageCount }, (_, index) => index + 1);

/**
 * Pages that a selection keeps, for showing as ticked tiles. Text that doesn't parse lists
 * nothing, so "only" keeps no pages and "except" keeps them all.
 */
export function includedPages(selection: PageSelection, pageCount: number): ReadonlySet<number> {
  const all = allPages(pageCount);
  if (selection.mode === 'all') return new Set(all);
  const parsed = parsePageRanges(selection.text, pageCount, { blank: true });
  const listed = new Set(parsed.ok ? parsed.pages.filter((page) => page !== BLANK) : []);
  return selection.mode === 'only' ? listed : new Set(all.filter((page) => !listed.has(page)));
}

/**
 * Tick or untick one page and rewrite the selection to match. "Only these pages" stays a list
 * of kept pages (in typed order when `keepOrder` is on); "All pages" and "All except" become a
 * list of left-out pages.
 */
export function togglePage(
  selection: PageSelection,
  pageCount: number,
  page: number,
  keep: boolean,
): PageSelection {
  if (typedOrder(selection)) {
    // Typed order is the point here: a ticked page goes last, an unticked one goes everywhere.
    const parsed = parsePageRanges(selection.text, pageCount, { keepOrder: true, blank: true });
    const typed = (parsed.ok ? parsed.pages : []).filter((candidate) => candidate !== page);
    return { ...selection, text: formatPageRanges(keep ? [...typed, page] : typed) };
  }
  const included = new Set(includedPages(selection, pageCount));
  if (keep) included.add(page);
  else included.delete(page);
  if (selection.mode === 'only') {
    return { ...selection, text: formatPageRanges([...included].sort((a, b) => a - b)) };
  }
  const excluded = allPages(pageCount).filter((candidate) => !included.has(candidate));
  return { ...selection, mode: 'except', text: formatPageRanges(excluded) };
}
