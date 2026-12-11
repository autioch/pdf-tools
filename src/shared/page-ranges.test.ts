import { describe, expect, it } from 'vitest';
import { BLANK, formatPageRanges, parsePageRanges } from './page-ranges';

const pages = (text: string, count = 12) => {
  const result = parsePageRanges(text, count);
  return result.ok ? result.pages : result.error;
};

describe('parsePageRanges', () => {
  it('reads single pages and ranges in document order without duplicates', () => {
    expect(pages('1-3, 7')).toEqual([1, 2, 3, 7]);
    expect(pages('7, 1-3, 2')).toEqual([1, 2, 3, 7]);
  });

  it('accepts any dash, spaces and other separators', () => {
    expect(pages('1–3; 5 — 6  9\u22129')).toEqual([1, 2, 3, 5, 6, 9]);
    expect(pages(' 2 , 4 ')).toEqual([2, 4]);
  });

  it('handles open-ended and reversed ranges', () => {
    expect(pages('10-')).toEqual([10, 11, 12]);
    expect(pages('-2')).toEqual([1, 2]);
    expect(pages('5-3')).toEqual([3, 4, 5]);
  });

  it('reports empty input', () => {
    expect(pages('  , ')).toEqual({ kind: 'empty' });
  });

  it('reports the part it could not read', () => {
    expect(pages('1-3, abc')).toEqual({ kind: 'syntax', part: 'abc' });
    expect(pages('-')).toEqual({ kind: 'syntax', part: '-' });
    expect(pages('1-2-3')).toEqual({ kind: 'syntax', part: '1-2-3' });
  });

  it('reports pages outside the document', () => {
    expect(pages('3, 15')).toEqual({ kind: 'out-of-range', page: 15 });
    expect(pages('0')).toEqual({ kind: 'out-of-range', page: 0 });
    expect(pages('20-')).toEqual({ kind: 'out-of-range', page: 20 });
  });
});

describe('parsePageRanges with keepOrder', () => {
  const ordered = (text: string) => parsePageRanges(text, 10, { keepOrder: true });

  it('keeps typed order and repeats, and walks reversed ranges backwards', () => {
    expect(ordered('3, 1-2, 5-4, 1')).toEqual({ ok: true, pages: [3, 1, 2, 5, 4, 1] });
  });

  it('still reports mistakes', () => {
    expect(ordered('3, 11')).toEqual({ ok: false, error: { kind: 'out-of-range', page: 11 } });
  });

  it('reads “blank” as a blank page only when asked', () => {
    const options = { keepOrder: true, blank: true };
    expect(parsePageRanges('1-2, Blank, blank 3', 5, options)).toEqual({
      ok: true,
      pages: [1, 2, BLANK, BLANK, 3],
    });
    expect(ordered('1, blank')).toEqual({ ok: false, error: { kind: 'syntax', part: 'blank' } });
  });
});

describe('formatPageRanges', () => {
  it('keeps pages in the order given, joining only rising runs', () => {
    expect(formatPageRanges([3, 1, 2, 5, 4, 1])).toBe('3, 1–2, 5, 4, 1');
  });

  it('collapses runs into ranges', () => {
    expect(formatPageRanges([1, 2, 3, 7, 9, 10])).toBe('1–3, 7, 9–10');
    expect(formatPageRanges([4])).toBe('4');
    expect(formatPageRanges([])).toBe('');
  });

  it('writes blank pages as “blank”, never inside a range', () => {
    expect(formatPageRanges([BLANK, 1, 2, BLANK, 3])).toBe('blank, 1–2, blank, 3');
  });
});
