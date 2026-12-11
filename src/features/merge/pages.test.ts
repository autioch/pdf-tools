import { describe, expect, it } from 'vitest';
import { ALL_PAGES, includedPages, resolvePages, togglePage, type PageMode } from './pages';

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

describe('includedPages', () => {
  const kept = (mode: PageMode, text: string) => [...includedPages({ mode, text }, 5)];

  it('lists the pages each mode keeps', () => {
    expect(kept('all', '')).toEqual([1, 2, 3, 4, 5]);
    expect(kept('only', '2-3')).toEqual([2, 3]);
    expect(kept('except', '2-3')).toEqual([1, 4, 5]);
  });

  it('treats text that does not parse as listing nothing', () => {
    expect(kept('only', 'x')).toEqual([]);
    expect(kept('except', '9')).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('togglePage', () => {
  it('adds and removes pages in "only" mode', () => {
    const one = togglePage({ mode: 'only', text: '' }, 5, 2, true);
    expect(one).toEqual({ mode: 'only', text: '2' });
    const two = togglePage(one, 5, 3, true);
    expect(two).toEqual({ mode: 'only', text: '2–3' });
    expect(togglePage(two, 5, 2, false)).toEqual({ mode: 'only', text: '3' });
  });

  it('turns unticking in "all" mode into a list of left-out pages', () => {
    const skipped = togglePage(ALL_PAGES, 5, 4, false);
    expect(skipped).toEqual({ mode: 'except', text: '4' });
    expect(togglePage(skipped, 5, 4, true)).toEqual({ mode: 'except', text: '' });
  });
});

describe('keepOrder', () => {
  const ordered = { mode: 'only', text: '3, 1, 3', keepOrder: true } as const;

  it('uses pages in typed order, repeats included', () => {
    expect(resolvePages(ordered, 4)).toEqual({
      ok: true,
      pages: [3, 1, 3],
      hint: '3 pages, in this order: 3, 1, 3',
    });
  });

  it('only applies to "Only these pages"', () => {
    const except = resolvePages({ ...ordered, mode: 'except' }, 4);
    expect(except.ok && except.pages).toEqual([2, 4]);
  });

  it('puts a ticked page last and removes every copy of an unticked one', () => {
    expect(togglePage(ordered, 4, 2, true).text).toBe('3, 1, 3, 2');
    expect(togglePage(ordered, 4, 3, false)).toEqual({ ...ordered, text: '1' });
  });
});

describe('blank pages', () => {
  const withBlank = { mode: 'only', text: '1-2, blank, 3', keepOrder: true } as const;

  it('adds a blank page where “blank” is typed', () => {
    expect(resolvePages(withBlank, 4)).toEqual({
      ok: true,
      pages: [1, 2, 0, 3],
      hint: '4 pages, in this order: 1–2, blank, 3',
    });
  });

  it('needs the typed order', () => {
    for (const mode of ['only', 'except'] as const) {
      const resolved = resolvePages({ mode, text: '1, blank' }, 4);
      expect(resolved).toMatchObject({ ok: false, tone: 'error' });
    }
  });

  it('names “blank” in the typed-order nudge', () => {
    const resolved = resolvePages({ ...withBlank, text: '' }, 4);
    expect(!resolved.ok && resolved.message).toContain('blank');
  });

  it('keeps blank pages when pages are ticked or unticked', () => {
    expect(includedPages(withBlank, 4)).toEqual(new Set([1, 2, 3]));
    expect(togglePage(withBlank, 4, 2, false).text).toBe('1, blank, 3');
    expect(togglePage(withBlank, 4, 4, true).text).toBe('1–2, blank, 3–4');
  });
});
