import type { PdfInfo } from '@lib/pdf';
import { describe, expect, it } from 'vitest';
import {
  addItems,
  canMerge,
  clearItems,
  initialState,
  moveItem,
  readyItems,
  removeItem,
  setItemStatus,
  setPhase,
  totalPages,
  type MergeItem,
  type MergeState,
} from './state';

const file = (name: string) => new File(['%PDF-1.7'], name);
const info = (pageCount: number) => ({ pageCount }) as PdfInfo;
const item = (id: string, pageCount = 1): MergeItem => ({
  id,
  file: file(`${id}.pdf`),
  status: 'ready',
  info: info(pageCount),
});
const ids = (state: MergeState) => state.items.map((i) => i.id);
const withItems = (...list: MergeItem[]) => addItems(initialState, list);

describe('list editing', () => {
  it('appends items in order', () => {
    expect(ids(withItems(item('a'), item('b')))).toEqual(['a', 'b']);
  });

  it('moves items up and down within bounds', () => {
    const state = withItems(item('a'), item('b'), item('c'));
    expect(ids(moveItem(state, 'c', -1))).toEqual(['a', 'c', 'b']);
    expect(ids(moveItem(state, 'a', 2))).toEqual(['b', 'c', 'a']);
    expect(moveItem(state, 'a', -1)).toBe(state);
    expect(moveItem(state, 'c', 1)).toBe(state);
    expect(moveItem(state, 'missing', 1)).toBe(state);
  });

  it('removes and clears items', () => {
    const state = withItems(item('a'), item('b'));
    expect(ids(removeItem(state, 'a'))).toEqual(['b']);
    expect(removeItem(state, 'missing')).toBe(state);
    expect(clearItems(state).items).toEqual([]);
  });

  it('resets a finished phase on edit but keeps "merging"', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'x.pdf' });
    expect(addItems(done, [item('b')]).phase).toEqual({ kind: 'idle' });
    const merging = setPhase(withItems(item('a')), { kind: 'merging' });
    expect(addItems(merging, [item('b')]).phase).toEqual({ kind: 'merging' });
  });
});

describe('setItemStatus', () => {
  it('replaces status fields without leaking old ones', () => {
    const state = addItems(initialState, [{ id: 'a', file: file('a.pdf'), status: 'checking' }]);
    const ready = setItemStatus(state, 'a', { status: 'ready', info: info(3) });
    expect(ready.items[0]).toMatchObject({ status: 'ready', info: { pageCount: 3 } });
    const failed = setItemStatus(ready, 'a', { status: 'error', error: 'bad' });
    expect(failed.items[0]).not.toHaveProperty('info');
  });

  it('ignores unknown ids (e.g. item removed while checking)', () => {
    const state = withItems(item('a'));
    expect(setItemStatus(state, 'gone', { status: 'error', error: 'x' })).toBe(state);
  });
});

describe('selectors', () => {
  it('counts only ready items', () => {
    const state = addItems(withItems(item('a', 2), item('b', 3)), [
      { id: 'c', file: file('c.pdf'), status: 'error', error: 'bad' },
    ]);
    expect(readyItems(state)).toHaveLength(2);
    expect(totalPages(state)).toBe(5);
  });

  it('allows merging with 2+ ready items, nothing checking and not already merging', () => {
    expect(canMerge(withItems(item('a')))).toBe(false);
    expect(canMerge(withItems(item('a'), item('b')))).toBe(true);
    const checking = addItems(withItems(item('a'), item('b')), [
      { id: 'c', file: file('c.pdf'), status: 'checking' },
    ]);
    expect(canMerge(checking)).toBe(false);
    expect(canMerge(setPhase(withItems(item('a'), item('b')), { kind: 'merging' }))).toBe(false);
  });
});
