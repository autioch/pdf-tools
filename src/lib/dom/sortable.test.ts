import { describe, expect, it } from 'vitest';
import { dropIndex } from './sortable';

describe('dropIndex', () => {
  // Three items of height 100 starting at 0: midpoints 50, 150, 250.
  const mids = [50, 150, 250];

  it('stays put near its own position', () => {
    expect(dropIndex(mids, 140, 1)).toBe(1);
    expect(dropIndex(mids, 160, 1)).toBe(1);
  });

  it('moves past the midpoints it crosses', () => {
    expect(dropIndex(mids, 10, 2)).toBe(0);
    expect(dropIndex(mids, 120, 2)).toBe(1);
    expect(dropIndex(mids, 300, 0)).toBe(2);
    expect(dropIndex(mids, 200, 0)).toBe(1);
  });

  it('never goes past the ends', () => {
    expect(dropIndex(mids, -500, 1)).toBe(0);
    expect(dropIndex(mids, 5000, 1)).toBe(2);
  });
});
