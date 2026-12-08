export type PdfErrorCode =
  'encrypted' | 'invalid' | 'empty-input' | 'invalid-pages' | 'too-large' | 'wrong-password';

/** Domain error for PDF operations. `source` names the offending input, if any. */
export class PdfError extends Error {
  override readonly name = 'PdfError';

  constructor(
    readonly code: PdfErrorCode,
    message: string,
    readonly source?: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/**
 * True for errors a browser throws when it can't allocate memory (a failed `ArrayBuffer`, an
 * array too long). Stack overflows are also `RangeError`s, but mean a malformed file instead.
 */
export function isOutOfMemory(error: unknown): boolean {
  return error instanceof RangeError && !/call stack/i.test(error.message);
}
