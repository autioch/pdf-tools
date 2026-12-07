import { describe, expect, it } from 'vitest';
import { hasPdfSignature, isPdfFile, toFilename } from './index';

const encode = (s: string) => new TextEncoder().encode(s);

describe('hasPdfSignature', () => {
  it('detects a header at the start', () => {
    expect(hasPdfSignature(encode('%PDF-1.7\n...'))).toBe(true);
  });
  it('detects a header after leading junk', () => {
    expect(hasPdfSignature(encode(`${' '.repeat(500)}%PDF-1.4`))).toBe(true);
  });
  it('rejects other content', () => {
    expect(hasPdfSignature(encode('PK\u0003\u0004 zip'))).toBe(false);
    expect(hasPdfSignature(new Uint8Array())).toBe(false);
  });
  it('ignores a header beyond the search window', () => {
    expect(hasPdfSignature(encode(`${' '.repeat(2000)}%PDF-1.4`))).toBe(false);
  });
});

describe('isPdfFile', () => {
  it('checks content rather than name', async () => {
    expect(await isPdfFile(new File([encode('%PDF-1.7')], 'x.txt'))).toBe(true);
    expect(await isPdfFile(new File([encode('hello')], 'x.pdf'))).toBe(false);
  });
});

describe('toFilename', () => {
  it.each([
    ['report', 'report.pdf'],
    ['  report.PDF ', 'report.pdf'],
    ['a/b:c*?', 'abc.pdf'],
    ['', 'merged.pdf'],
    ['...', 'merged.pdf'],
    ['.pdf', 'merged.pdf'],
  ])('%j → %s', (input, expected) => {
    expect(toFilename(input, 'pdf', 'merged')).toBe(expected);
  });
});
