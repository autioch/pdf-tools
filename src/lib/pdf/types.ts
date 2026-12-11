import type { PdfFont } from './fonts';
import type { PdfPermissions } from './permissions';
/** A named PDF input. `name` is used only for error messages. */
export interface PdfSource {
  readonly name: string;
  readonly bytes: Uint8Array;
  /** Password for an encrypted file. Used to open it, never stored or written out. */
  readonly password?: string | undefined;
}

/** Document metadata from the PDF's info dictionary. Dates are ISO 8601 strings. */
export interface PdfMetadata {
  readonly title: string | null;
  readonly author: string | null;
  readonly subject: string | null;
  /** The application that created the original document (e.g. "Microsoft Word"). */
  readonly creator: string | null;
  /** The library or tool that wrote the PDF. */
  readonly producer: string | null;
  readonly created: string | null;
  readonly modified: string | null;
}

/** A group of pages sharing one size. */
export interface PdfPageSize {
  /** Standard paper name when it matches one ("A4", "Letter"), otherwise null. */
  readonly name: string | null;
  readonly orientation: 'portrait' | 'landscape' | 'square';
  readonly widthMm: number;
  readonly heightMm: number;
  readonly count: number;
}

/** Where the file's bytes go. Parts add up to `total`. */
export interface PdfSizeBreakdown {
  readonly total: number;
  readonly images: number;
  readonly fonts: number;
  /** Page content streams and form XObjects: text and vector drawings. */
  readonly content: number;
  /** Embedded file streams (attachments). */
  readonly attachments: number;
  /** XMP metadata streams. */
  readonly metadata: number;
  /**
   * Everything else: object and cross-reference tables, the page tree, annotations and form
   * fields, bookmarks, colour profiles, and space left unused by earlier edits.
   */
  readonly other: number;
}

/** Features worth knowing about before merging. */
export interface PdfFeatures {
  /** Fillable form fields (AcroForm), counting each field once however many widgets it has. */
  readonly formFields: number;
  /** Links to web addresses (link annotations with a URI action). Kept in a merge. */
  readonly links: number;
  /** A bookmark outline. */
  readonly bookmarks: boolean;
  /** JavaScript actions anywhere in the document. */
  readonly javascript: boolean;
  /** Embedded files or file attachment annotations. */
  readonly attachments: boolean;
  /** Actions that open other programs or files, send form data, or play media. */
  readonly riskyActions: boolean;
  /** A digital signature (or a document timestamp). It can't carry over to a new file. */
  readonly signed: boolean;
  /** Tagged for assistive technology: a structure tree that gives reading order and roles. */
  readonly tagged: boolean;
  /** The document's language (`/Lang`), e.g. "en-US"; null when not set. */
  readonly language: string | null;
}

export interface PdfInfo {
  readonly pageCount: number;
  /** PDF version from the header or catalog, e.g. "1.7". */
  readonly version: string | null;
  readonly pageSizes: readonly PdfPageSize[];
  /** The first page's size in PDF points, as displayed (rotation applied); null without pages. */
  readonly firstPage: { readonly width: number; readonly height: number } | null;
  readonly metadata: PdfMetadata;
  readonly size: PdfSizeBreakdown;
  /** Number of images, not counting transparency masks. */
  readonly imageCount: number;
  readonly features: PdfFeatures;
  /** The first words of text on the first pages, unformatted; null if none could be read. */
  readonly excerpt: string | null;
  /** Embedded fonts, biggest first. */
  readonly fonts: readonly PdfFont[];
  /**
   * Encrypted with an empty user password, so it opened without asking; its owner password can
   * only limit what readers do.
   */
  readonly limitsOnly: boolean;
  /** What that owner password forbids (printing, copying…); null when nothing. */
  readonly restrictions: PdfPermissions | null;
}
