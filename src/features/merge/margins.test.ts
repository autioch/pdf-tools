import { describe, expect, it } from 'vitest';
import { NO_MARGINS, resolveMargins } from './margins';

const MM = 72 / 25.4;

describe('resolveMargins', () => {
  it('gives nothing while the option is off', () => {
    expect(resolveMargins(NO_MARGINS)).toEqual({ ok: true, margins: undefined });
  });

  it('turns one width in mm into points on every side', () => {
    const resolved = resolveMargins({ ...NO_MARGINS, mode: 'add', all: '7,5' });
    expect(resolved.ok && resolved.margins).toMatchObject({
      mode: 'add',
      top: 7.5 * MM,
      left: 7.5 * MM,
    });
  });

  it('takes each side on its own when asked', () => {
    const sides = { top: '0', right: '5', bottom: '10', left: '20' };
    const resolved = resolveMargins({ ...NO_MARGINS, mode: 'trim', each: true, sides });
    expect(resolved.ok && resolved.margins).toEqual({
      mode: 'trim',
      top: 0,
      right: 5 * MM,
      bottom: 10 * MM,
      left: 20 * MM,
    });
  });

  it('says what to type when a width is empty, not a number, or too wide', () => {
    for (const all of ['', '-3', 'ten', '101']) {
      expect(resolveMargins({ ...NO_MARGINS, mode: 'add', all })).toMatchObject({ ok: false });
    }
  });
});
