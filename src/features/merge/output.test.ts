import type { PdfInfo } from '@lib/pdf';
import { describe, expect, it } from 'vitest';
import { finishSettings, outputFilename, zeroBasedRotations } from './output';
import { ALL_PAGES } from './pages';
import {
  addItems,
  initialState,
  setOutput,
  setPassword,
  setProtect,
  setShrink,
  type MergeItem,
  type MergeState,
} from './state';

const item = (id: string, pageCount = 1): MergeItem => ({
  id,
  file: new File(['%PDF-1.7'], `${id}.pdf`),
  pages: ALL_PAGES,
  status: 'ready',
  info: { pageCount } as PdfInfo,
});

const withItems = (...list: MergeItem[]): MergeState => addItems(initialState, list);

describe('finishSettings', () => {
  it('leaves everything off by default', () => {
    expect(finishSettings(initialState)).toEqual({
      pageSize: undefined,
      pageNumbers: undefined,
      watermark: undefined,
      margins: undefined,
      flatten: false,
      compress: undefined,
      password: undefined,
      removeRestrictions: false,
    });
  });

  it('passes the shrink level with "keep sharp"', () => {
    expect(finishSettings(setShrink(initialState, 'smallest')).compress).toEqual({
      quality: 0.5,
      dpi: 100,
      keepSharp: true,
    });
  });

  it('passes a password only once one is typed', () => {
    const protect = setProtect(initialState, true);
    expect(finishSettings(protect).password).toBeUndefined();
    expect(finishSettings(setPassword(protect, 'secret')).password).toBe('secret');
  });
});

describe('outputFilename', () => {
  it('uses what was typed, with the extension of the kind of result', () => {
    const state = withItems(item('a'), item('b'));
    expect(outputFilename(state, ' report ')).toBe('report.pdf');
    expect(outputFilename(setOutput(state, 'split'), 'parts')).toBe('parts.zip');
    expect(outputFilename(setOutput(state, 'text'), 'notes.txt')).toBe('notes.txt');
  });

  it('falls back to the default name', () => {
    const two = withItems(item('a'), item('b'));
    expect(outputFilename(two, '')).toBe('merged.pdf');
    expect(outputFilename(withItems(item('a')), '')).toBe('a-edited.pdf');
    expect(outputFilename(setOutput(two, 'compare'), '')).toBe('comparison.pdf');
  });

  it('names one page saved as an image after its file and page', () => {
    const state = setOutput(withItems(item('scan')), 'images');
    expect(outputFilename(state, '')).toBe('scan-p1.jpg');
    expect(outputFilename(setOutput(withItems(item('scan', 3)), 'images'), '')).toBe(
      'scan-images.zip',
    );
  });
});

describe('zeroBasedRotations', () => {
  it('counts pages from 0', () => {
    expect(zeroBasedRotations({ ...item('a', 3), rotations: { 1: 90, 3: 270 } })).toEqual({
      0: 90,
      2: 270,
    });
  });

  it('is empty without turns', () => {
    expect(zeroBasedRotations(item('a'))).toEqual({});
  });
});
