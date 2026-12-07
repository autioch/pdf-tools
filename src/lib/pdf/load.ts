import { EncryptedPDFError, PDFDocument } from 'pdf-lib';
import { PdfError } from './errors';

/** Load a PDF, translating library errors into {@link PdfError}. Internal to this module. */
export async function loadDocument(bytes: Uint8Array, source: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (cause) {
    if (cause instanceof EncryptedPDFError) {
      throw new PdfError(
        'encrypted',
        `“${source}” is password-protected. Remove the password and add it again.`,
        source,
        { cause },
      );
    }
    throw new PdfError(
      'invalid',
      `“${source}” can’t be read as a PDF. It may be damaged.`,
      source,
      { cause },
    );
  }
}
