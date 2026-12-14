import { describe, expect, it } from 'vitest';
import { pickCommit } from './build-commit';

const SHA = '2411892a'.padEnd(40, '0');
const OTHER = 'abcdef12'.padEnd(40, '0');

describe('pickCommit', () => {
  it('prefers the commit the host names', () => {
    expect(pickCommit(SHA, () => OTHER)).toBe(SHA);
  });

  it('falls back to the checkout', () => {
    expect(pickCommit(undefined, () => `${OTHER}\n`)).toBe(OTHER);
    expect(pickCommit('main', () => OTHER)).toBe(OTHER);
  });

  it('gives nothing without a full commit id', () => {
    expect(pickCommit(undefined, () => 'fatal: not a git repository')).toBeUndefined();
    expect(
      pickCommit(undefined, () => {
        throw new Error('no git');
      }),
    ).toBeUndefined();
  });
});
