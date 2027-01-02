import { describe, expect, it } from 'vitest';
import type { PdfInfo } from '@lib/pdf';
import { ALL_PAGES } from './pages';
import { addItems, clearItems, initialState, removeItem, setPhase, type MergeItem } from './state';
import { filesSummary, lineText, saveLabel, statusText, undoText } from './status-text';

const file = (name: string, bytes = 8) => new File(['x'.repeat(bytes)], name);
const ready = (id: string, pageCount = 1): MergeItem => ({
  id,
  file: file(`${id}.pdf`),
  pages: ALL_PAGES,
  status: 'ready',
  info: { pageCount } as PdfInfo,
});

describe('saveLabel', () => {
  it('saves one file as a PDF and merges more', () => {
    expect(saveLabel(initialState)).toBe('Merge PDFs');
    expect(saveLabel(addItems(initialState, [ready('a')]))).toBe('Save PDF');
    expect(saveLabel(addItems(initialState, [ready('a'), ready('b')]))).toBe('Merge PDFs');
  });
});

describe('statusText', () => {
  it('asks for files first, then says what one file can do', () => {
    expect(statusText(initialState)).toBe('Add files first.');
    expect(statusText(addItems(initialState, [ready('a')]))).toBe(
      'Add more files to merge them into one.',
    );
    expect(statusText(addItems(initialState, [ready('a'), ready('b')]))).toBe('');
  });

  it('names the saved file', () => {
    const done = setPhase(addItems(initialState, [ready('a')]), {
      kind: 'done',
      filename: 'a-edited.pdf',
    });
    expect(statusText(done)).toBe('Done! a-edited.pdf is in your downloads.');
  });
});

describe('lineText', () => {
  it('adds what was chosen in the details', () => {
    const item = ready('a', 4);
    expect(
      lineText({
        ...item,
        pages: { mode: 'only', text: '1-2' },
        rotations: { 2: 90 },
        ocr: 'eng',
      } as MergeItem),
    ).toBe('4 pages · 8\u00a0B · keeping 2 pages · turned · text recognition');
    expect(lineText({ ...item, pages: { mode: 'only', text: '9' } })).toBe(
      '4 pages · 8\u00a0B · pages to check',
    );
  });

  it('gives pages and size, or what stops the file', () => {
    expect(lineText(ready('a', 3))).toBe('3 pages · 8\u00a0B');
    const base = { id: 'x', file: file('x.pdf'), pages: ALL_PAGES };
    expect(lineText({ ...base, status: 'checking' })).toBe('Reading… · 8\u00a0B');
    expect(lineText({ ...base, status: 'checking', password: 'p' })).toBe('Opening…');
    expect(lineText({ ...base, status: 'locked', error: null })).toBe(
      'Needs its password to open.',
    );
    expect(lineText({ ...base, status: 'error', error: 'Not a PDF.' })).toBe('Not a PDF.');
  });
});

describe('filesSummary', () => {
  it('counts files and pages, with the size when known', () => {
    expect(filesSummary(1, 1, null)).toBe('1 file · 1 page');
    expect(filesSummary(2, 5, 'about 2 MB')).toBe('2 files · 5 pages · about 2 MB');
  });
});

describe('undoText', () => {
  it('names one removed file, or counts them', () => {
    const state = addItems(initialState, [ready('a'), ready('b')]);
    expect(undoText(state.removed)).toBeNull();
    expect(undoText(removeItem(state, 'a').removed)).toBe('Removed “a.pdf”.');
    expect(undoText(clearItems(state).removed)).toBe('Removed 2 files.');
  });
});
