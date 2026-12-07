import { describe, expect, it } from 'vitest';
import { formatPageRanges, parsePageRanges } from './page-ranges';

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

describe('formatPageRanges', () => {
  it('collapses runs into ranges', () => {
    expect(formatPageRanges([1, 2, 3, 7, 9, 10])).toBe('1–3, 7, 9–10');
    expect(formatPageRanges([4])).toBe('4');
    expect(formatPageRanges([])).toBe('');
  });
});
