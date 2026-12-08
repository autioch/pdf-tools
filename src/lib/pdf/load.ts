import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';
import { isOutOfMemory, PdfError } from './errors';

/** Load a PDF, translating library errors into {@link PdfError}. Internal to this module. */
export async function loadDocument(bytes: Uint8Array, source: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (cause) {
    if (cause instanceof EncryptedPDFError) {
      throw new PdfError(
        'encrypted',
        `“${source}” is password-protected. Remove the password first, then add it again.`,
        source,
        { cause },
      );
    }
    if (isOutOfMemory(cause)) {
      throw new PdfError('too-large', `“${source}” is too big for your browser to open.`, source, {
        cause,
      });
    }
    throw new PdfError('invalid', `“${source}” looks damaged, or isn’t really a PDF.`, source, {
      cause,
    });
  }
}
