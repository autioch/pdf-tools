import type { PdfInfo, PdfReport } from '@lib/pdf';
import { describe, expect, it } from 'vitest';
import {
  addItems,
  canMerge,
  clearItems,
  defaultName,
  estimateSize,
  firstInvalidPages,
  firstInvalidParts,
  itemParts,
  setOutput,
  setStamp,
  setWatermark,
  setMargins,
  comparePlan,
  setComparison,
  duplicateItem,
  outputMargins,
  marginsProblem,
  outputWatermark,
  setImageDpi,
  setImageFormat,
  outputExtension,
  pageImages,
  setView,
  setShrink,
  setPageNumbers,
  setPageSize,
  setProtect,
  setFlatten,
  setKeepSharp,
  setPassword,
  outputPassword,
  setImageFit,
  setOcr,
  ocrPages,
  pdfBlob,
  setSplit,
  totalParts,
  isHeavy,
  isTooBig,
  MAX_FILE_BYTES,
  WARN_TOTAL_BYTES,
  initialState,
  moveItem,
  moveItemTo,
  readyItems,
  setBlankPages,
  blankStillIn,
  leaveOutBlank,
  removeItem,
  setItemStatus,
  setPages,
  setPhase,
  setReport,
  setProgress,
  rotatePage,
  totalPages,
  unlockItem,
  type MergeItem,
  type MergeState,
} from './state';
import { ALL_PAGES } from './pages';
import { newStamp } from './stamp';

const file = (name: string) => new File(['%PDF-1.7'], name);
const info = (pageCount: number) => ({ pageCount }) as PdfInfo;
const item = (id: string, pageCount = 1): MergeItem => ({
  id,
  file: file(`${id}.pdf`),
  pages: ALL_PAGES,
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

  it('moves items to an absolute position, clamped', () => {
    const state = withItems(item('a'), item('b'), item('c'));
    expect(ids(moveItemTo(state, 'c', 0))).toEqual(['c', 'a', 'b']);
    expect(ids(moveItemTo(state, 'a', 9))).toEqual(['b', 'c', 'a']);
    expect(moveItemTo(state, 'b', 1)).toBe(state);
    expect(moveItemTo(state, 'missing', 0)).toBe(state);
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
    const state = addItems(initialState, [
      { id: 'a', file: file('a.pdf'), pages: ALL_PAGES, status: 'checking' },
    ]);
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
      { id: 'c', file: file('c.pdf'), pages: ALL_PAGES, status: 'error', error: 'bad' },
    ]);
    expect(readyItems(state)).toHaveLength(2);
    expect(totalPages(state)).toBe(5);
  });

  it('estimates the size from the chosen pages’ share of each file', () => {
    const sized = (id: string, pageCount: number, total: number, images: number): MergeItem => ({
      id,
      file: file(`${id}.pdf`),
      pages: ALL_PAGES,
      status: 'ready',
      info: { pageCount, size: { total, images } } as PdfInfo,
    });
    const state = withItems(sized('a', 4, 4000, 3000), sized('b', 1, 1000, 0));
    expect(estimateSize(state)).toEqual({ total: 5000, images: 3000 });
    const half = setPages(state, 'a', { mode: 'only', text: '1-2' });
    expect(estimateSize(half)).toEqual({ total: 3000, images: 1500 });
    // A page selection that can't be used yet adds nothing.
    expect(estimateSize(setPages(state, 'a', { mode: 'only', text: '9' }))).toEqual({
      total: 1000,
      images: 0,
    });
    expect(estimateSize(initialState)).toEqual({ total: 0, images: 0 });
  });

  it('allows merging with 1+ ready items, nothing checking and not already merging', () => {
    expect(canMerge(initialState)).toBe(false);
    expect(canMerge(withItems(item('a')))).toBe(true);
    const checking = addItems(withItems(item('a'), item('b')), [
      { id: 'c', file: file('c.pdf'), pages: ALL_PAGES, status: 'checking' },
    ]);
    expect(canMerge(checking)).toBe(false);
    expect(canMerge(setPhase(withItems(item('a'), item('b')), { kind: 'merging' }))).toBe(false);
  });

  it('names the output after the file when there is only one', () => {
    expect(defaultName(withItems(item('report')))).toBe('report-edited');
    expect(defaultName(withItems(item('a'), item('b')))).toBe('merged');
  });
});

describe('page selection', () => {
  it('records a change of "keep the order I type" alone', () => {
    const state = withItems(item('a'));
    const only = setPages(state, 'a', { mode: 'only', text: '2, 1' });
    const ordered = setPages(only, 'a', { mode: 'only', text: '2, 1', keepOrder: true });
    expect(ordered).not.toBe(only);
    expect(setPages(ordered, 'a', { mode: 'only', text: '2, 1', keepOrder: true })).toBe(ordered);
  });

  const state = withItems(item('a', 10), item('b', 2));

  it('counts only the chosen pages', () => {
    const next = setPages(state, 'a', { mode: 'only', text: '1-3' });
    expect(totalPages(next)).toBe(5);
    expect(setPages(state, 'a', { mode: 'except', text: '1-3' }).items[0]?.pages.mode).toBe(
      'except',
    );
  });

  it('blocks merging until every selection is valid', () => {
    const broken = setPages(state, 'b', { mode: 'only', text: '5' });
    expect(firstInvalidPages(broken)?.id).toBe('b');
    expect(canMerge(broken)).toBe(false);
    expect(totalPages(broken)).toBe(10);
  });

  it('keeps the selection when the status changes and skips no-op edits', () => {
    const chosen = setPages(state, 'a', { mode: 'only', text: '2' });
    expect(setPages(chosen, 'a', { mode: 'only', text: '2' })).toBe(chosen);
    const failed = setItemStatus(chosen, 'a', { status: 'error', error: 'x' });
    expect(failed.items[0]?.pages).toEqual({ mode: 'only', text: '2' });
  });
});

describe('limits', () => {
  // A File whose reported size is large without allocating anything.
  const sized = (name: string, size: number) =>
    Object.defineProperty(new File([], name), 'size', { value: size });

  it('flags single files over the hard limit', () => {
    expect(isTooBig(sized('a.pdf', MAX_FILE_BYTES + 1))).toBe(true);
    expect(isTooBig(sized('a.pdf', MAX_FILE_BYTES))).toBe(false);
  });

  it('warns when the files to read add up to too much, ignoring files with errors', () => {
    const big = (id: string): MergeItem => ({
      ...item(id),
      file: sized(`${id}.pdf`, WARN_TOTAL_BYTES / 2 + 1),
    });
    expect(isHeavy(withItems(big('a')))).toBe(false);
    expect(isHeavy(withItems(big('a'), big('b')))).toBe(true);
    const failed = setItemStatus(withItems(big('a'), big('b')), 'b', {
      status: 'error',
      error: 'x',
    });
    expect(isHeavy(failed)).toBe(false);
  });
});

describe('password-protected files', () => {
  const locked: MergeItem = {
    id: 'a',
    file: file('a.pdf'),
    pages: ALL_PAGES,
    status: 'locked',
    error: null,
  };

  it('retries with a password and keeps it once the file opens', () => {
    const trying = unlockItem(withItems(locked), 'a', 'secret');
    expect(trying.items[0]).toMatchObject({ status: 'checking', password: 'secret' });
    const open = setItemStatus(trying, 'a', { status: 'ready', info: info(2) });
    expect(open.items[0]).toMatchObject({ status: 'ready', password: 'secret' });
  });

  it('only unlocks locked files', () => {
    const state = withItems(item('b'));
    expect(unlockItem(state, 'b', 'x')).toBe(state);
  });
});

describe('setProgress', () => {
  const progress = { stage: 'reading', done: 1, total: 3 } as const;

  it('records progress while merging', () => {
    const merging = setPhase(withItems(item('a')), { kind: 'merging' });
    expect(setProgress(merging, progress).phase).toEqual({ kind: 'merging', progress });
  });

  it('ignores progress once the merge has ended', () => {
    const canceled = setPhase(withItems(item('a')), { kind: 'canceled' });
    expect(setProgress(canceled, progress)).toBe(canceled);
  });
});

describe('rotatePage', () => {
  it('turns a page 90° at a time and forgets it after a full turn', () => {
    let state = withItems(item('a'));
    state = rotatePage(state, 'a', 2);
    expect(state.items[0]?.rotations).toEqual({ 2: 90 });
    state = rotatePage(rotatePage(rotatePage(state, 'a', 2), 'a', 2), 'a', 2);
    expect(state.items[0]?.rotations).toEqual({});
  });

  it('keeps rotations when the status changes', () => {
    const state = rotatePage(withItems(item('a')), 'a', 1);
    const errored = setItemStatus(state, 'a', { status: 'error', error: 'x' });
    expect(errored.items[0]?.rotations).toEqual({ 1: 90 });
  });
});

describe('separate PDFs', () => {
  it('switches output mode, keeping items and clearing an old result', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'x.pdf' });
    const next = setOutput(done, 'split');
    expect(next.output).toBe('split');
    expect(next.phase.kind).toBe('idle');
    expect(ids(next)).toEqual(['a']);
    expect(setOutput(next, 'split')).toBe(next);
    expect(setOutput(setPhase(next, { kind: 'merging' }), 'merge').output).toBe('split');
  });

  it('cuts each file into one PDF per kept page by default', () => {
    const state = setOutput(withItems(item('a', 3), item('b', 2)), 'split');
    expect(totalParts(state)).toBe(5);
    const [a] = readyItems(state);
    expect(a && itemParts(a)).toMatchObject({ ok: true, parts: [[1], [2], [3]] });
  });

  it('stores split settings per file and keeps them through status changes', () => {
    let state = setOutput(withItems(item('a', 4)), 'split');
    const split = { mode: 'every', every: '3', ranges: '' } as const;
    state = setSplit(state, 'a', split);
    expect(setSplit(state, 'a', { ...split })).toBe(state);
    state = setItemStatus(state, 'a', { status: 'ready', info: info(4) });
    expect(state.items[0]?.split).toEqual(split);
    expect(totalParts(state)).toBe(2);
  });

  it('blocks saving while a file’s split settings are unusable, only in split mode', () => {
    const merge = setSplit(withItems(item('a', 2)), 'a', { mode: 'ranges', every: '', ranges: '' });
    expect(firstInvalidParts(merge)).toBeUndefined();
    expect(canMerge(merge)).toBe(true);
    const split = setOutput(merge, 'split');
    expect(firstInvalidParts(split)?.id).toBe('a');
    expect(canMerge(split)).toBe(false);
  });

  it('names the ZIP after the file, or "split"', () => {
    expect(defaultName(setOutput(withItems(item('a')), 'split'))).toBe('a-split');
    expect(defaultName(setOutput(withItems(item('a'), item('b')), 'split'))).toBe('split');
  });
});

describe('images', () => {
  const image = (): MergeItem => ({
    id: 'p',
    file: file('photo.jpg'),
    pages: ALL_PAGES,
    status: 'ready',
    info: info(1),
    converted: new Blob(['%PDF-1.7']),
    rotations: { 1: 90 },
  });

  it('reads the converted PDF for an image, the file itself otherwise', () => {
    const photo = image();
    expect(pdfBlob(photo)).toBe(photo.status === 'ready' ? photo.converted : undefined);
    const doc = item('a');
    expect(pdfBlob(doc)).toBe(doc.file);
  });

  it('converts an image again when its page size changes, keeping its other settings', () => {
    const state = withItems(image());
    expect(setImageFit(state, 'p', 'a4')).toBe(state);
    const next = setImageFit(state, 'p', 'image');
    expect(next.items[0]).toMatchObject({ status: 'checking', fit: 'image', rotations: { 1: 90 } });
    const ready = setItemStatus(next, 'p', { status: 'ready', info: info(1) });
    expect(ready.items[0]?.fit).toBe('image');
  });

  it('ignores page size changes for PDFs', () => {
    const state = withItems(item('a'));
    expect(setImageFit(state, 'a', 'image')).toBe(state);
  });

  it('drops any extension from the default name', () => {
    expect(defaultName(withItems(image()))).toBe('photo-edited');
  });
});

describe('make it smaller', () => {
  it('is off by default and clears an old result when changed', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'x.pdf' });
    expect(done.shrink).toBeNull();
    const next = setShrink(done, 'screen');
    expect(next).toMatchObject({ shrink: 'screen', phase: { kind: 'idle' } });
    expect(setShrink(next, 'screen')).toBe(next);
    expect(setShrink(setPhase(next, { kind: 'merging' }), null).shrink).toBe('screen');
  });
});

describe('page size', () => {
  it('keeps pages as they are by default, and holds the choice while merging', () => {
    const state = withItems(item('a'));
    expect(state.pageSize).toBeNull();
    const a4 = setPageSize(state, 'a4');
    expect(a4.pageSize).toBe('a4');
    expect(setPageSize(a4, 'a4')).toBe(a4);
    expect(setPageSize(setPhase(a4, { kind: 'merging' }), null).pageSize).toBe('a4');
  });
});

describe('page numbers', () => {
  it('are off by default and keep their position until merging', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'x.pdf' });
    expect(done.pageNumbers).toBeNull();
    const next = setPageNumbers(done, 'top-right');
    expect(next).toMatchObject({ pageNumbers: 'top-right', phase: { kind: 'idle' } });
    expect(setPageNumbers(next, 'top-right')).toBe(next);
    expect(setPageNumbers(setPhase(next, { kind: 'merging' }), null).pageNumbers).toBe('top-right');
  });
});

describe('blank pages', () => {
  it('offers to leave out blank-looking pages, and only those the selection still takes', () => {
    const state = setBlankPages(withItems(item('a', 8)), 'a', [3, 7]);
    const [a] = state.items;
    expect(a && blankStillIn(a)).toEqual([3, 7]);
    const left = leaveOutBlank(state, 'a');
    expect(left.items[0]?.pages).toEqual({ mode: 'except', text: '3, 7' });
    expect(left.items[0] && blankStillIn(left.items[0])).toEqual([]);
    expect(leaveOutBlank(left, 'a')).toBe(left);
  });

  it('keeps pages the visitor already left out, and works on "only these pages"', () => {
    const state = setBlankPages(withItems(item('a', 8)), 'a', [3, 7]);
    const except = setPages(state, 'a', { mode: 'except', text: '1' });
    expect(leaveOutBlank(except, 'a').items[0]?.pages).toEqual({ mode: 'except', text: '1, 3, 7' });
    const only = setPages(state, 'a', { mode: 'only', text: '2-4' });
    expect(only.items[0] && blankStillIn(only.items[0])).toEqual([3]);
    expect(leaveOutBlank(only, 'a').items[0]?.pages).toEqual({ mode: 'only', text: '2, 4' });
  });

  it('makes no offer for a file that is all blank, or with nothing blank', () => {
    const state = withItems(item('a', 2));
    expect(setBlankPages(state, 'a', [1, 2])).toBe(state);
    expect(setBlankPages(state, 'a', [])).toBe(state);
  });
});

describe('keep diagrams sharp', () => {
  it('is on by default; changing it clears an old result, but not while merging', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'm.pdf' });
    expect(done.keepSharp).toBe(true);
    const off = setKeepSharp(done, false);
    expect(off).toMatchObject({ keepSharp: false, phase: { kind: 'idle' } });
    expect(setKeepSharp(off, false)).toBe(off);
    expect(setKeepSharp(setPhase(off, { kind: 'merging' }), true).keepSharp).toBe(false);
  });
});

describe('flatten forms and notes', () => {
  it('is off by default; changing it clears an old result, but not while merging', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'm.pdf' });
    expect(done.flatten).toBe(false);
    const next = setFlatten(done, true);
    expect(next).toMatchObject({ flatten: true, phase: { kind: 'idle' } });
    expect(setFlatten(next, true)).toBe(next);
    expect(setFlatten(setPhase(next, { kind: 'merging' }), false).flatten).toBe(true);
  });
});

describe('protect with a password', () => {
  it('is off by default, and uses the password only when ticked and not empty', () => {
    const state = withItems(item('a'));
    expect(outputPassword(state)).toBeUndefined();
    const typed = setPassword(state, 'secret');
    expect(outputPassword(typed)).toBeUndefined();
    const on = setProtect(typed, true);
    expect(outputPassword(on)).toBe('secret');
    expect(outputPassword(setPassword(on, ''))).toBeUndefined();
    // An empty password doesn't block saving: the file is just saved without one.
    expect(canMerge(setPassword(on, ''))).toBe(true);
  });

  it('clears an old result when changed, keeps references when nothing changes, and is locked while saving', () => {
    const done = setPhase(withItems(item('a')), { kind: 'done', filename: 'x.pdf' });
    const on = setProtect(done, true);
    expect(on.phase.kind).toBe('idle');
    expect(setProtect(on, true)).toBe(on);
    const typed = setPassword(on, 'a');
    expect(setPassword(typed, 'a')).toBe(typed);
    const merging = setPhase(typed, { kind: 'merging' });
    expect(setPassword(merging, 'b')).toBe(merging);
    expect(setProtect(merging, false)).toBe(merging);
  });
});

describe('text recognition', () => {
  it('turns on per file, keeps the language, and survives a re-check', () => {
    const state = withItems(item('a'), item('b'));
    const on = setOcr(state, 'a', 'pol');
    expect(on.items.map((i) => i.ocr)).toEqual(['pol', undefined]);
    expect(setOcr(on, 'a', 'pol')).toBe(on);
    expect(setOcr(on, 'a', null).items[0]?.ocr).toBeUndefined();
    expect(setOcr(on, 'missing', 'eng')).toBe(on);
    const rechecked = setItemStatus(on, 'a', { status: 'checking' });
    expect(rechecked.items[0]?.ocr).toBe('pol');
  });

  it('reads only the pages that end up in the result, each once', () => {
    const [scan] = readyItems(withItems(item('scan', 6)));
    if (!scan) throw new Error('no item');
    expect(ocrPages(scan, 'merge')).toEqual([1, 2, 3, 4, 5, 6]);
    const picked = { ...scan, pages: { mode: 'only' as const, text: '5, 2, 2', keepOrder: true } };
    expect(ocrPages(picked, 'merge')).toEqual([2, 5]);
    const cut = { ...picked, split: { mode: 'ranges' as const, every: '1', ranges: '2' } };
    expect(ocrPages(cut, 'split')).toEqual([2]);
    const blank = { ...scan, pages: { mode: 'only' as const, text: 'blank, 4', keepOrder: true } };
    expect(ocrPages(blank, 'merge')).toEqual([4]);
  });
});

describe('list view', () => {
  it('starts as cards and switches to the table and back', () => {
    expect(initialState.view).toBe('cards');
    const table = setView(withItems(item('a')), 'table');
    expect(table.view).toBe('table');
    expect(setView(table, 'table')).toBe(table);
    expect(setView(table, 'cards').view).toBe('cards');
  });

  it('keeps the files and the job running when switching', () => {
    const merging = setPhase(withItems(item('a')), { kind: 'merging' });
    const switched = setView(merging, 'table');
    expect(switched.items).toBe(merging.items);
    expect(switched.phase).toBe(merging.phase);
  });
});

describe('setReport', () => {
  const report = { pageCount: 1 } as PdfReport;
  it('adds the report only to the save it belongs to', () => {
    const done = setPhase(initialState, { kind: 'done', filename: 'a.pdf' });
    const next = setReport(done, 'a.pdf', report);
    expect(next.phase).toMatchObject({ kind: 'done', filename: 'a.pdf', report });
    expect(setReport(done, 'b.pdf', report)).toBe(done);
    expect(setReport(initialState, 'a.pdf', report)).toBe(initialState);
  });
});

describe('pages as images', () => {
  const images = (state: MergeState) => setOutput(state, 'images');

  it('lists every chosen page, file by file', () => {
    const state = images(
      setPages(withItems(item('a', 3), item('b', 2)), 'a', {
        mode: 'only',
        text: '3, blank, 1',
        keepOrder: true,
      }),
    );
    // A blank page added by “blank” would be an empty image: it's skipped.
    expect(pageImages(state).map(({ item, page }) => `${item.id}:${page}`)).toEqual([
      'a:3',
      'a:1',
      'b:1',
      'b:2',
    ]);
  });

  it('saves one page as an image file and more as a ZIP', () => {
    const one = images(withItems(item('report')));
    expect(defaultName(one)).toBe('report-p1');
    expect(outputExtension(one)).toBe('jpg');
    expect(outputExtension(setImageFormat(one, 'png'))).toBe('png');
    const many = images(withItems(item('report', 4)));
    expect(defaultName(many)).toBe('report-images');
    expect(outputExtension(many)).toBe('zip');
    expect(defaultName(images(withItems(item('a'), item('b'))))).toBe('images');
  });

  it('defaults to JPEG at 150 dpi and keeps the same state for no change', () => {
    expect(initialState).toMatchObject({ imageFormat: 'jpeg', imageDpi: 150 });
    expect(setImageFormat(initialState, 'jpeg')).toBe(initialState);
    expect(setImageDpi(initialState, 150)).toBe(initialState);
    expect(setImageDpi(initialState, 300).imageDpi).toBe(300);
    const merging = setPhase(initialState, { kind: 'merging' });
    expect(setImageFormat(merging, 'png')).toBe(merging);
  });
});

describe('watermark', () => {
  it('is off until ticked and given text', () => {
    expect(outputWatermark(initialState)).toBeUndefined();
    const ticked = setWatermark(initialState, { watermark: true });
    expect(outputWatermark(ticked)).toBeUndefined();
    const typed = setWatermark(ticked, { watermarkText: '  Draft ' });
    expect(outputWatermark(typed)).toEqual({
      text: 'Draft',
      position: 'diagonal',
      strength: 'medium',
    });
    expect(outputWatermark(setWatermark(typed, { watermark: false }))).toBeUndefined();
  });

  it('keeps the same state for no change, and while merging', () => {
    expect(setWatermark(initialState, { watermarkPosition: 'diagonal' })).toBe(initialState);
    const merging = setPhase(initialState, { kind: 'merging' });
    expect(setWatermark(merging, { watermark: true })).toBe(merging);
    expect(setWatermark(initialState, { watermarkStrength: 'strong' }).watermarkStrength).toBe(
      'strong',
    );
  });
});

describe('duplicateItem', () => {
  it('copies a ready card, settings and all, right after it', () => {
    const state = setPages(withItems(item('a', 3), item('b')), 'a', { mode: 'only', text: '2' });
    const next = duplicateItem(state, 'a', 'a2');
    expect(next.items.map((i) => i.id)).toEqual(['a', 'a2', 'b']);
    expect(next.items[1]).toMatchObject({ file: state.items[0]?.file, pages: { text: '2' } });
    expect(duplicateItem(state, 'missing', 'x')).toBe(state);
    const merging = setPhase(state, { kind: 'merging' });
    expect(duplicateItem(merging, 'a', 'x')).toBe(merging);
  });
});

describe('text output', () => {
  it('names the file after a single source, with .txt', () => {
    const state = setOutput(withItems(item('a')), 'text');
    expect(outputExtension(state)).toBe('txt');
    expect(defaultName(state)).toBe('a');
    expect(defaultName(setOutput(withItems(item('a'), item('b')), 'text'))).toBe('text');
  });

  it('ignores PDF options that would block saving a PDF', () => {
    const state = setMargins(withItems(item('a')), { mode: 'add', all: 'x' });
    expect(canMerge(state)).toBe(false);
    expect(canMerge(setOutput(state, 'text'))).toBe(true);
  });
});

describe('compare', () => {
  const state = setOutput(withItems(item('a', 2), item('b', 3)), 'compare');

  it('shows the files as a table and pairs each with the first', () => {
    expect(state.view).toBe('table');
    const plan = comparePlan(state);
    expect(plan?.first.id).toBe('a');
    expect(plan?.pairs.map((pair) => [pair.item.id, pair.firstPages, pair.pages])).toEqual([
      ['b', [1, 2], [1, 2, 3]],
    ]);
    expect(comparePlan(withItems(item('a', 2)))).toBeNull();
  });

  it('saves a report only once every file is compared and one differs', () => {
    const key = comparePlan(state)?.pairs[0]?.key ?? '';
    expect(canMerge(state)).toBe(false);
    const same = setComparison(state, 'b', { key, status: 'done', differences: [] });
    expect(canMerge(same)).toBe(false);
    const extra = { first: null, other: 3, text: true, looks: true };
    const differ = setComparison(state, 'b', { key, status: 'done', differences: [extra] });
    expect(canMerge(differ)).toBe(true);
    // Choosing other pages makes the comparison out of date.
    expect(canMerge(setPages(differ, 'b', { mode: 'only', text: '1' }))).toBe(false);
  });
});

describe('margins', () => {
  it('are off until a mode is chosen, then apply the typed widths', () => {
    expect(outputMargins(initialState)).toBeUndefined();
    const added = setMargins(initialState, { mode: 'add', all: '25,4' });
    expect(outputMargins(added)).toEqual({ mode: 'add', top: 72, right: 72, bottom: 72, left: 72 });
    const each = setMargins(added, { each: true, sides: { left: '0' } });
    expect(outputMargins(each)).toMatchObject({ left: 0, top: 10 * (72 / 25.4) });
  });

  it('block saving while a width is wrong, except for images', () => {
    const wrong = setMargins(initialState, { mode: 'trim', all: '101' });
    expect(marginsProblem(wrong)).toMatch(/from 0 to 100 mm/);
    expect(canMerge(setMargins(withItems(item('a')), { mode: 'trim', all: 'x' }))).toBe(false);
    const images = setOutput(wrong, 'images');
    expect(marginsProblem(images)).toBeUndefined();
    expect(outputMargins(images)).toBeUndefined();
  });

  it('keeps the same state for no change, and while merging', () => {
    expect(setMargins(initialState, { all: '10', sides: { top: '10' } })).toBe(initialState);
    const merging = setPhase(initialState, { kind: 'merging' });
    expect(setMargins(merging, { mode: 'add' })).toBe(merging);
  });
});

describe('signature or stamp', () => {
  const image = new File([], 'sig.png');
  const state = withItems(item('a', 3));

  it('is added, changed and removed per file', () => {
    const added = setStamp(state, 'a', newStamp(image));
    expect(added.items[0]?.stamp).toMatchObject({ image, pages: 'last', size: 25 });
    const moved = setStamp(added, 'a', { spot: 'top-right' });
    expect(moved.items[0]?.stamp?.spot).toBe('top-right');
    expect(setStamp(moved, 'a', { spot: 'top-right' })).toBe(moved);
    expect(setStamp(moved, 'a', null).items[0]?.stamp).toBeUndefined();
    // Settings without an image change nothing.
    expect(setStamp(state, 'a', { size: 40 })).toBe(state);
  });

  it('blocks saving while its page isn’t among the kept pages, except for images', () => {
    const stamped = setStamp(state, 'a', { ...newStamp(image), pages: 'number', page: '9' });
    expect(canMerge(stamped)).toBe(false);
    expect(canMerge(setStamp(stamped, 'a', { page: '2' }))).toBe(true);
    expect(canMerge(setOutput(stamped, 'images'))).toBe(true);
  });
});
