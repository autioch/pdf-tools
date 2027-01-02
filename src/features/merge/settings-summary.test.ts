import { describe, expect, it } from 'vitest';
import type { PdfInfo } from '@lib/pdf';
import { ALL_PAGES } from './pages';
import { settingsSummary } from './settings-summary';
import {
  addItems,
  initialState,
  setFlatten,
  setMargins,
  setPageNumbers,
  setPageSize,
  setPassword,
  setProtect,
  setRemoveRestrictions,
  setWatermark,
  type MergeItem,
} from './state';

const none = { title: '', author: '' };
const limited: MergeItem = {
  id: 'a',
  file: new File(['x'], 'a.pdf'),
  pages: ALL_PAGES,
  status: 'ready',
  info: { pageCount: 1, restrictions: { print: false } } as unknown as PdfInfo,
};

describe('settingsSummary', () => {
  it('says nothing changes while every setting is at its default', () => {
    expect(settingsSummary(initialState, none)).toBe('None: pages stay as they are.');
  });

  it('lists what is set, in the order of the fields', () => {
    let state = setPageSize(initialState, 'a4');
    state = setMargins(state, { mode: 'add', all: '7,5' });
    state = setPageNumbers(state, 'top-right');
    state = setWatermark(state, { watermark: true, watermarkText: 'Draft' });
    state = setFlatten(state, true);
    state = setPassword(setProtect(state, true), 'secret');
    expect(settingsSummary(state, { title: 'Report', author: 'Ann' })).toBe(
      'A4 pages · 7.5 mm white margin · page numbers at the top right · watermark “Draft” · ' +
        'forms and notes flattened · password · title “Report” · author “Ann”',
    );
  });

  it('leaves out what has no effect yet: a watermark or password with nothing typed', () => {
    let state = setWatermark(initialState, { watermark: true, watermarkText: '  ' });
    state = setProtect(state, true);
    expect(settingsSummary(state, none)).toBe('None: pages stay as they are.');
  });

  it('flags a margin to check and names trimming per side', () => {
    expect(settingsSummary(setMargins(initialState, { mode: 'trim', all: 'x' }), none)).toBe(
      'A margin to check',
    );
    expect(settingsSummary(setMargins(initialState, { mode: 'trim', each: true }), none)).toBe(
      'Edges trimmed',
    );
  });

  it('says whether an owner’s restrictions stay, once a file has some', () => {
    const state = addItems(initialState, [limited]);
    expect(settingsSummary(state, none)).toBe('Restrictions kept');
    expect(settingsSummary(setRemoveRestrictions(state, true), none)).toBe('Restrictions removed');
  });

  it('cuts long typed text', () => {
    expect(settingsSummary(initialState, { title: 'a'.repeat(40), author: '' })).toBe(
      `Title “${'a'.repeat(23)}…”`,
    );
  });
});
