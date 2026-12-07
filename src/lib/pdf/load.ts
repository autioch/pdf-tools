import { EncryptedPDFError, PDFDocument } from 'pdf-lib';
import { PdfError } from './errors';

/** Load a PDF, translating library errors into {@link PdfError}. Internal to this module. */
export async function loadDocument(bytes: Uint8Array, source: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (cause) {
    if (cause instanceof EncryptedPDFError) {
      throw new PdfError('encrypted', `"${source}" is password-protected.`, source, { cause });
    }
    throw new PdfError('invalid', `"${source}" is not a valid PDF file.`, source, { cause });
  }
}
