import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';
import { isOutOfMemory, PdfError } from './errors';
import { readRestrictions, type PdfPermissions } from './permissions';

export interface LoadedDocument {
  readonly doc: PDFDocument;
  /**
   * True when the file is encrypted with an empty user password: viewers open it without
   * asking, and the owner password only limits editing, copying or printing.
   */
  readonly limitsOnly: boolean;
  /** For such a file, what its owner password forbids; null when it forbids nothing. */
  readonly restrictions: PdfPermissions | null;
}

const open = (bytes: Uint8Array, password?: string) =>
  PDFDocument.load(bytes, { updateMetadata: false, ...(password !== undefined && { password }) });

/** Load a PDF, translating library errors into {@link PdfError}. Internal to this module. */
export async function loadDocument(
  bytes: Uint8Array,
  source: string,
  password?: string,
): Promise<LoadedDocument> {
  try {
    if (password !== undefined) {
      return { doc: await open(bytes, password), limitsOnly: false, restrictions: null };
    }
    try {
      return { doc: await open(bytes), limitsOnly: false, restrictions: null };
    } catch (cause) {
      if (!(cause instanceof EncryptedPDFError)) throw cause;
      // An empty user password opens without asking in every viewer (bank statements use it
      // to forbid editing). If '' doesn't work either, the file really needs a password.
      try {
        const doc = await open(bytes, '');
        return { doc, limitsOnly: true, restrictions: await readRestrictions(bytes) };
      } catch {
        throw cause;
      }
    }
  } catch (cause) {
    if (cause instanceof EncryptedPDFError) {
      throw new PdfError('encrypted', `“${source}” is password-protected.`, source, { cause });
    }
    // The library signals a bad password with a plain Error; its message is the only marker.
    if (password !== undefined && cause instanceof Error && /password/i.test(cause.message)) {
      throw new PdfError('wrong-password', 'That password didn’t work.', source, { cause });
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
