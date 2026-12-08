import { describe, expect, it } from 'vitest';
import { estimateText, shrinkAdvice } from './estimate';

const MB = 1024 * 1024;

describe('estimateText', () => {
  it('rounds to a readable size, or says nothing without files', () => {
    expect(estimateText({ total: 12.3 * MB, images: 0 })).toBe('about 12 MB');
    expect(estimateText({ total: 0, images: 0 })).toBeNull();
  });
});

describe('shrinkAdvice', () => {
  it('judges by how much of the result is images', () => {
    expect(shrinkAdvice({ total: 12 * MB, images: 9 * MB })).toBe(
      'Images are 9 MB of the 12 MB, so this can help a lot.',
    );
    expect(shrinkAdvice({ total: 12 * MB, images: 3 * MB })).toBe(
      'Images are 3 MB of the 12 MB, so this can help a bit.',
    );
    expect(shrinkAdvice({ total: 12 * MB, images: MB })).toBe(
      'Mostly text and fonts, so this won’t change much.',
    );
    expect(shrinkAdvice({ total: 0, images: 0 })).toBeNull();
  });
});
