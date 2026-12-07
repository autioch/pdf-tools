import { describe, expect, it } from 'vitest';
import { ALL_PAGES, resolvePages, type PageMode } from './pages';

const resolve = (mode: PageMode, text: string, pageCount = 12) =>
  resolvePages({ mode, text }, pageCount);

describe('resolvePages', () => {
  it('uses every page by default', () => {
    expect(resolvePages(ALL_PAGES, 3)).toEqual({ ok: true, pages: [1, 2, 3], hint: '' });
  });

  it('keeps only the listed pages', () => {
    expect(resolve('only', '7, 1-3')).toEqual({
      ok: true,
      pages: [1, 2, 3, 7],
      hint: 'Keeping 4 of 12 pages: 1–3, 7',
    });
  });

  it('leaves out the listed pages', () => {
    expect(resolve('except', '2-11')).toEqual({
      ok: true,
      pages: [1, 12],
      hint: 'Keeping 2 of 12 pages: 1, 12',
    });
  });

  it('nudges instead of failing while nothing is typed', () => {
    expect(resolve('only', ' ')).toMatchObject({ ok: false, tone: 'hint' });
    expect(resolve('except', '')).toMatchObject({ ok: true, pages: expect.any(Array) });
  });

  it('explains mistakes', () => {
    expect(resolve('only', '1, x')).toEqual({
      ok: false,
      tone: 'error',
      message: '“x” isn’t a page number. Try something like 1–3, 7.',
    });
    expect(resolve('only', '13', 12)).toMatchObject({
      message: 'There’s no page 13: this file has 12 pages.',
    });
    expect(resolve('except', '1-')).toMatchObject({ ok: false, tone: 'error' });
  });
});
