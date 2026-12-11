import type { PDFDocument } from '@cantoo/pdf-lib';
import type { PdfMetadata } from './types';

/** pdf-lib getters throw on malformed values; a broken field must not hide the others. */
function safely<T>(read: () => T | undefined): T | null {
  try {
    return read() ?? null;
  } catch {
    return null;
  }
}

const text = (read: () => string | undefined): string | null => {
  const value = safely(read)?.trim();
  return value ? value : null;
};

const date = (read: () => Date | undefined): string | null => {
  const value = safely(read);
  return value && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
};

export function readMetadata(doc: PDFDocument): PdfMetadata {
  return {
    title: text(() => doc.getTitle()),
    author: text(() => doc.getAuthor()),
    subject: text(() => doc.getSubject()),
    creator: text(() => doc.getCreator()),
    producer: text(() => doc.getProducer()),
    created: date(() => doc.getCreationDate()),
    modified: date(() => doc.getModificationDate()),
  };
}

/** The document's language (`/Lang`), e.g. "en-US"; null when unset or unreadable. */
export const readLanguage = (doc: PDFDocument): string | null => text(() => doc.getLanguage());

const HEADER = /%PDF-(\d\.\d)/;

/** Version from the file header; the catalog's /Version overrides it when newer. */
export function readVersion(head: Uint8Array, catalogVersion: string | null): string | null {
  const match = HEADER.exec(new TextDecoder('latin1').decode(head.subarray(0, 1024)));
  const header = match?.[1] ?? null;
  if (catalogVersion && (!header || catalogVersion > header)) return catalogVersion;
  return header;
}
