import { describe, expect, it } from 'vitest';
import { newStamp, stampTarget, type StampSettings } from './stamp';

const stamp = (patch: Partial<StampSettings> = {}): StampSettings => ({
  ...newStamp(new File([], 'sig.png')),
  ...patch,
});

describe('stampTarget', () => {
  it('puts it on the last kept page by default, in the order the pages are saved', () => {
    expect(stampTarget(stamp(), [3, 1, 2])).toEqual({ ok: true, pages: [2] });
    expect(stampTarget(stamp({ pages: 'first' }), [3, 1, 2])).toEqual({ ok: true, pages: [3] });
  });

  it('puts it on every kept page once', () => {
    expect(stampTarget(stamp({ pages: 'all' }), [1, 2, 2])).toEqual({ ok: true, pages: [1, 2] });
  });

  it('takes a typed page only if it is kept', () => {
    const numbered = (page: string) => stampTarget(stamp({ pages: 'number', page }), [1, 2, 4]);
    expect(numbered(' 4 ')).toEqual({ ok: true, pages: [4] });
    expect(numbered('3')).toEqual({
      ok: false,
      message: 'Page 3 isn’t among the pages you’re keeping.',
    });
    expect(numbered('')).toMatchObject({ ok: false });
    expect(numbered('1.5')).toMatchObject({ ok: false });
  });
});
