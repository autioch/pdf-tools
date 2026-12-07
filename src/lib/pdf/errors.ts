export type PdfErrorCode = 'encrypted' | 'invalid' | 'empty-input' | 'invalid-pages';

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
