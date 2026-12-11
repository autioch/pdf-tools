import { describe, expect, it } from 'vitest';
import {
  EVERY_PAGE,
  partFilename,
  resolveParts,
  sumReports,
  uniqueNames,
  type SplitSelection,
} from './split';

const split = (patch: Partial<SplitSelection>): SplitSelection => ({ ...EVERY_PAGE, ...patch });
const parts = (result: ReturnType<typeof resolveParts>) => (result.ok ? result.parts : result);

describe('resolveParts', () => {
  it('puts every kept page in its own PDF', () => {
    expect(parts(resolveParts(EVERY_PAGE, [3, 1], 4))).toEqual([[3], [1]]);
    // A blank page on its own would be an empty PDF; in groups it stays.
    expect(parts(resolveParts(EVERY_PAGE, [3, 0, 1], 4))).toEqual([[3], [1]]);
    expect(parts(resolveParts(split({ mode: 'every', every: '2' }), [3, 0, 1], 4))).toEqual([
      [3, 0],
      [1],
    ]);
  });

  it('cuts kept pages into runs of N, the last one shorter', () => {
    const result = resolveParts(split({ mode: 'every', every: '2' }), [1, 2, 3, 5, 6], 6);
    expect(parts(result)).toEqual([[1, 2], [3, 5], [6]]);
    expect(result.ok && result.hint).toBe('3 PDFs: 1–2 · 3, 5 · 6');
  });

  it('asks for a page count it can use', () => {
    expect(resolveParts(split({ mode: 'every', every: '' }), [1], 1)).toMatchObject({
      ok: false,
      tone: 'hint',
    });
    for (const every of ['0', '1.5', 'two']) {
      expect(resolveParts(split({ mode: 'every', every }), [1], 1)).toMatchObject({
        ok: false,
        tone: 'error',
      });
    }
  });

  it('makes one PDF per semicolon-separated group of ranges', () => {
    const result = resolveParts(
      split({ mode: 'ranges', ranges: '1–3; 4-6 ;7;' }),
      [1, 2, 3, 4, 5, 6, 7],
      7,
    );
    expect(parts(result)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  });

  it('drops pages the selection leaves out, and flags a group left empty', () => {
    const kept = [1, 3, 4];
    expect(parts(resolveParts(split({ mode: 'ranges', ranges: '1-3; 4' }), kept, 4))).toEqual([
      [1, 3],
      [4],
    ]);
    expect(resolveParts(split({ mode: 'ranges', ranges: '1; 2' }), kept, 4)).toEqual({
      ok: false,
      tone: 'error',
      message: '“2” has none of the pages you’re keeping.',
    });
  });

  it('explains ranges it can’t read', () => {
    expect(resolveParts(split({ mode: 'ranges', ranges: ' ; ' }), [1], 1)).toMatchObject({
      ok: false,
      tone: 'hint',
    });
    expect(resolveParts(split({ mode: 'ranges', ranges: '1; 9' }), [1], 2)).toMatchObject({
      ok: false,
      tone: 'error',
      message: 'There’s no page 9: this file has 2 pages.',
    });
  });

  it('shortens the hint when there are many PDFs', () => {
    const result = resolveParts(EVERY_PAGE, [1, 2, 3, 4, 5, 6, 7, 8], 8);
    expect(result.ok && result.hint).toBe('8 PDFs: 1 · 2 · 3 · 4 · 5 · 6 · …');
  });
});

describe('partFilename', () => {
  it('names a part after its pages', () => {
    expect(partFilename('report.pdf', [1, 2, 3], 0)).toBe('report-p1-3.pdf');
    expect(partFilename('Report.PDF', [7], 2)).toBe('Report-p7.pdf');
    expect(partFilename('a.pdf', [1, 2, 5], 0)).toBe('a-p1-2_5.pdf');
    expect(partFilename('photo.jpeg', [1], 0)).toBe('photo-p1.pdf');
  });

  it('falls back to the part number when the page list is long', () => {
    const pages = Array.from({ length: 30 }, (_, index) => index * 2 + 1);
    expect(partFilename('a.pdf', pages, 3)).toBe('a-part4.pdf');
  });
});

describe('uniqueNames', () => {
  it('numbers repeats, ignoring letter case', () => {
    expect(uniqueNames(['a-p1.pdf', 'b-p1.pdf', 'A-p1.pdf', 'a-p1.pdf'])).toEqual([
      'a-p1.pdf',
      'b-p1.pdf',
      'A-p1 (2).pdf',
      'a-p1 (3).pdf',
    ]);
  });

  it('keeps any extension last', () => {
    expect(uniqueNames(['a-p1.jpg', 'a-p1.jpg'])).toEqual(['a-p1.jpg', 'a-p1 (2).jpg']);
  });
});

describe('sumReports', () => {
  it('adds up each kind', () => {
    const one = { scripts: 1, launches: 0, submits: 2, attachments: 0, other: 1 };
    expect(sumReports([one, one])).toEqual({
      scripts: 2,
      launches: 0,
      submits: 4,
      attachments: 0,
      other: 2,
    });
  });
});
