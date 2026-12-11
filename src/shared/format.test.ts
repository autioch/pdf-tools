import { describe, expect, it } from 'vitest';
import { formatBytes, pluralize, stripExtension } from './format';

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1536, '1.5 KB'],
    [10 * 1024, '10 KB'],
    [5.25 * 1024 * 1024, '5.3 MB'],
    [-1, '—'],
    [Number.NaN, '—'],
  ])('%d → %s', (input, expected) => {
    expect(formatBytes(input)).toBe(expected);
  });
});

describe('pluralize', () => {
  it('uses singular for 1 and plural otherwise', () => {
    expect(pluralize(1, 'page')).toBe('1 page');
    expect(pluralize(0, 'page')).toBe('0 pages');
    expect(pluralize(3, 'file')).toBe('3 files');
  });
});

describe('stripExtension', () => {
  it.each([
    ['photo.jpg', 'photo'],
    ['report.final.pdf', 'report.final'],
    ['notes', 'notes'],
    ['.pdf', ''],
  ])('%j → %j', (name, base) => {
    expect(stripExtension(name)).toBe(base);
  });
});
