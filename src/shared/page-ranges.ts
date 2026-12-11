/** Why a page range string couldn't be read. Messages are left to the caller. */
export type PageRangeError =
  | { readonly kind: 'empty' }
  | { readonly kind: 'syntax'; readonly part: string }
  | { readonly kind: 'out-of-range'; readonly page: number };

/** Pages (1-based) or the reason they couldn't be read. */
export type PageRangeResult =
  | { readonly ok: true; readonly pages: readonly number[] }
  | { readonly ok: false; readonly error: PageRangeError };

// People type ranges with whatever dash their keyboard or autocorrect produces.
const DASHES = /[\u2010-\u2015\u2212]/g;
const PART = /^(\d*)-(\d*)$/;

/** In a page list, a blank page: what the word `blank` gives when `blank` is allowed. */
export const BLANK = 0;

export interface PageRangeOptions {
  /** Keep pages in the order typed, repeats included (`3, 1-2, 5-4, 1` → 3, 1, 2, 5, 4, 1). */
  readonly keepOrder?: boolean;
  /** Read the word `blank` as {@link BLANK}. Only meaningful with `keepOrder`. */
  readonly blank?: boolean;
}

/**
 * Parse page ranges like `1-3, 7, 10-` (1-based, inclusive) for a document of `pageCount` pages.
 * Accepts commas, semicolons or spaces between parts, any dash, open ends (`-3`, `10-`) and
 * reversed ranges (`5-3`). Returns the pages sorted in document order, without duplicates,
 * unless `keepOrder` is set.
 */
export function parsePageRanges(
  text: string,
  pageCount: number,
  { keepOrder = false, blank = false }: PageRangeOptions = {},
): PageRangeResult {
  const parts = text
    .replace(DASHES, '-')
    .replace(/\s*-\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: { kind: 'empty' } };

  const pages: number[] = [];
  for (const part of parts) {
    if (blank && part.toLowerCase() === 'blank') {
      pages.push(BLANK);
      continue;
    }
    const range = parseRange(part, pageCount);
    if (!range) return { ok: false, error: { kind: 'syntax', part } };
    const [from, to] = range;
    const outside = [from, to].find((page) => page < 1 || page > pageCount);
    if (outside !== undefined) return { ok: false, error: { kind: 'out-of-range', page: outside } };
    const step = from <= to ? 1 : -1;
    for (let page = from; page !== to + step; page += step) pages.push(page);
  }
  if (keepOrder) return { ok: true, pages };
  return { ok: true, pages: [...new Set(pages)].sort((a, b) => a - b) };
}

function parseRange(part: string, pageCount: number): [number, number] | null {
  if (/^\d+$/.test(part)) return [Number(part), Number(part)];
  const match = PART.exec(part);
  const [, start = '', end = ''] = match ?? [];
  if (!match || (start === '' && end === '')) return null;
  const from = start === '' ? 1 : Number(start);
  const to = end === '' ? pageCount : Number(end);
  return [from, to];
}

/**
 * Format 1-based pages as compact ranges: `[1, 2, 3, 7]` → `1–3, 7`. Only rising runs are
 * joined, so pages in any order format back to the same order. {@link BLANK} becomes `blank`.
 */
export function formatPageRanges(pages: readonly number[]): string {
  const ranges: string[] = [];
  let start: number | undefined;
  let previous: number | undefined;
  const flush = () => {
    if (start === undefined || previous === undefined) return;
    ranges.push(start === previous ? String(start) : `${start}–${previous}`);
  };
  for (const page of pages) {
    if (page === BLANK) {
      flush();
      ranges.push('blank');
      start = previous = undefined;
      continue;
    }
    if (previous !== undefined && page === previous + 1) {
      previous = page;
      continue;
    }
    flush();
    start = page;
    previous = page;
  }
  flush();
  return ranges.join(', ');
}
