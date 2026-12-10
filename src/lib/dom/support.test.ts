import { describe, expect, it } from 'vitest';
import { missingFeatures } from './support';

/** A Worker stand-in that reads its options like a browser that knows `type` does. */
class ModuleWorker {
  constructor(url: string, options?: WorkerOptions) {
    void options?.type;
    throw new SyntaxError(`bad URL ${url}`);
  }

  terminate(): void {
    // Never reached: the constructor throws.
  }
}

/** One that ignores the options, like browsers before module workers. */
class ClassicWorker {
  constructor(url: string) {
    throw new SyntaxError(`bad URL ${url}`);
  }

  terminate(): void {
    // Never reached: the constructor throws.
  }
}

const modern = {
  Worker: ModuleWorker as unknown as typeof Worker,
  OffscreenCanvas: function OffscreenCanvas() {
    // A stand-in: only its presence is checked.
  } as unknown as typeof OffscreenCanvas,
  createImageBitmap: (() => Promise.reject(new Error('unused'))) as typeof createImageBitmap,
};

describe('missingFeatures', () => {
  it('finds nothing missing in a current browser', () => {
    expect(missingFeatures(modern)).toEqual([]);
  });

  it('names each missing feature', () => {
    expect(missingFeatures({ ...modern, Worker: undefined })).toEqual(['Worker', 'module workers']);
    expect(
      missingFeatures({ ...modern, Worker: ClassicWorker as unknown as typeof Worker }),
    ).toEqual(['module workers']);
    expect(missingFeatures({ ...modern, OffscreenCanvas: undefined })).toEqual(['OffscreenCanvas']);
    expect(missingFeatures({ ...modern, createImageBitmap: undefined })).toEqual([
      'createImageBitmap',
    ]);
  });
});
