import { describe, expect, it } from 'vitest';
import { describeComparison, pairPages, type PageDifference } from './compare';

const differs = (page: number, text: boolean, looks: boolean): PageDifference => ({
  first: page,
  other: page,
  text,
  looks,
});

describe('pairPages', () => {
  it('pairs pages by position, with null where one file runs out', () => {
    expect(pairPages([1, 2], [3, 1, 2])).toEqual([
      { first: 1, other: 3 },
      { first: 2, other: 1 },
      { first: null, other: 2 },
    ]);
  });
});

describe('describeComparison', () => {
  it('says what matches and which pages differ', () => {
    expect(describeComparison([], 'text')).toBe('Same text.');
    expect(describeComparison([], 'looks')).toBe('Looks the same.');
    const changed = [differs(2, true, false), differs(3, true, true), differs(4, true, true)];
    expect(describeComparison(changed, 'text')).toBe('Text differs on pages 2–4.');
    expect(describeComparison(changed, 'looks')).toBe('Looks different on pages 3–4.');
  });

  it('adds how many pages more or fewer the file has', () => {
    const extra = { first: null, other: 3, text: true, looks: true };
    expect(describeComparison([extra], 'text')).toBe('Same text on the shared pages. 1 more page.');
    const missing = { first: 2, other: null, text: true, looks: true };
    expect(describeComparison([differs(1, false, true), missing, missing], 'looks')).toBe(
      'Looks different on page 1. 2 pages fewer.',
    );
  });
});
