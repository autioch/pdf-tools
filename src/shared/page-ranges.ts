/** Why a page range string couldn't be read. Messages are left to the caller. */
export type PageRangeError =
  | { readonly kind: 'empty' }
  | { readonly kind: 'syntax'; readonly part: string }
  | { readonly kind: 'out-of-range'; readonly page: number };

/** Pages (1-based, sorted, unique) or the reason they couldn't be read. */
export type PageRangeResult =
  | { readonly ok: true; readonly pages: readonly number[] }
  | { readonly ok: false; readonly error: PageRangeError };

// People type ranges with whatever dash their keyboard or autocorrect produces.
const DASHES = /[\u2010-\u2015\u2212]/g;
const PART = /^(\d*)-(\d*)$/;

/**
 * Parse page ranges like `1-3, 7, 10-` (1-based, inclusive) for a document of `pageCount` pages.
 * Accepts commas, semicolons or spaces between parts, any dash, open ends (`-3`, `10-`) and
 * reversed ranges (`5-3`). Returns the pages sorted in document order, without duplicates.
 */
export function parsePageRanges(text: string, pageCount: number): PageRangeResult {
  const parts = text
    .replace(DASHES, '-')
    .replace(/\s*-\s*/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: { kind: 'empty' } };

  const pages = new Set<number>();
  for (const part of parts) {
    const range = parseRange(part, pageCount);
    if (!range) return { ok: false, error: { kind: 'syntax', part } };
    const [from, to] = range;
    const outside = [from, to].find((page) => page < 1 || page > pageCount);
    if (outside !== undefined) return { ok: false, error: { kind: 'out-of-range', page: outside } };
    for (let page = from; page <= to; page++) pages.add(page);
  }
  return { ok: true, pages: [...pages].sort((a, b) => a - b) };
}

function parseRange(part: string, pageCount: number): [number, number] | null {
  if (/^\d+$/.test(part)) return [Number(part), Number(part)];
  const match = PART.exec(part);
  const [, start = '', end = ''] = match ?? [];
  if (!match || (start === '' && end === '')) return null;
  const from = start === '' ? 1 : Number(start);
  const to = end === '' ? pageCount : Number(end);
  return from <= to ? [from, to] : [to, from];
}

/** Format sorted 1-based pages as compact ranges: `[1, 2, 3, 7]` → `1–3, 7`. */
export function formatPageRanges(pages: readonly number[]): string {
  const ranges: string[] = [];
  let start: number | undefined;
  let previous: number | undefined;
  const flush = () => {
    if (start === undefined || previous === undefined) return;
    ranges.push(start === previous ? String(start) : `${start}–${previous}`);
  };
  for (const page of pages) {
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
