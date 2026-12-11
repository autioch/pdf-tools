import { PDFDocument } from '@cantoo/pdf-lib';
import { appendPages, checkPages, finishDocument, type Rotation } from './build';
import type { ImageCompression, ImageEncoder } from './compress-images';
import { PdfError } from './errors';
import { loadDocument } from './load';
import { strictest, type PdfPermissions } from './permissions';
import type { PageNumberPosition } from './page-numbers';
import type { PageSize } from './page-size';
import type { SanitizeReport } from './sanitize';
import { readStructure, writeStructure, type SourceStructure } from './structure';
import type { PdfSource } from './types';

export type { Rotation } from './build';

/** A merge input. Without `pages`, every page is used. */
export interface MergeSource extends PdfSource {
  /** Zero-based page indices to copy, in the order given. */
  readonly pages?: readonly number[] | undefined;
  /** Extra clockwise turn per zero-based page index, added to the page's own rotation. */
  readonly rotations?: Readonly<Record<number, Rotation>> | undefined;
}

export interface MergeOptions {
  /** Title stored in the output document's metadata. */
  readonly title?: string | undefined;
  /** Author stored in the output's metadata; none when empty. */
  readonly author?: string | undefined;
  /** Fit every page of the result to this paper size, keeping its orientation. */
  readonly pageSize?: PageSize | undefined;
  /** Number the result's pages from 1 at this spot. */
  readonly pageNumbers?: PageNumberPosition | undefined;
  /** Draw form fields and annotations (except links) into the pages, so they can't change. */
  readonly flatten?: boolean | undefined;
  /** Re-encode large images to make the file smaller (in the worker only). */
  readonly compress?: ImageCompression | undefined;
  /** Encrypt the result (AES-256) so it opens only with this password. */
  readonly password?: string | undefined;
  /**
   * Leave out the limits (printing, copying…) that sources opened without a password carry.
   * By default the result keeps the strictest of them.
   */
  readonly removeRestrictions?: boolean | undefined;
}

/** What only the worker can supply: functions don't cross `postMessage`. */
export interface WorkerTools {
  readonly encodeImage?: ImageEncoder | undefined;
}

/** How far a merge has got: `done` of `total` sources read, then the output being saved. */
export interface MergeProgress {
  readonly stage: 'reading' | 'saving';
  readonly done: number;
  readonly total: number;
}

export interface MergeResult {
  readonly bytes: Uint8Array;
  /** Active content left out of the output (scripts, launch actions, attachments…). */
  readonly report: SanitizeReport;
}

/**
 * Concatenate the pages of `sources`, in order, into a single new PDF without active content.
 * `onProgress` is called before each source is read and once more before saving.
 * Throws {@link PdfError} if the input is empty, any source cannot be read, or a page list
 * is empty or points outside its document.
 */
export async function mergePdfs(
  sources: readonly MergeSource[],
  options: MergeOptions = {},
  onProgress: (progress: MergeProgress) => void = () => undefined,
  { encodeImage }: WorkerTools = {},
): Promise<MergeResult> {
  if (sources.length === 0) {
    throw new PdfError('empty-input', 'No files to merge.');
  }

  const total = sources.length;
  const output = await PDFDocument.create();
  const structure: SourceStructure[] = [];
  let restrictions: PdfPermissions | null = null;
  for (const [done, source] of sources.entries()) {
    onProgress({ stage: 'reading', done, total });
    const loaded = await loadDocument(source.bytes, source.name, source.password);
    const { doc } = loaded;
    if (loaded.restrictions) {
      restrictions = restrictions
        ? strictest(restrictions, loaded.restrictions)
        : loaded.restrictions;
    }
    const indices = pickPages(source, doc.getPageCount());
    const pages = await appendPages(output, doc, indices, source.rotations);
    structure.push(readStructure(source.name, doc, output, indices, pages));
  }
  writeStructure(output, structure);
  onProgress({ stage: 'saving', done: total, total });
  return finishDocument(output, {
    title: options.title,
    author: options.author,
    pageSize: options.pageSize,
    pageNumbers: options.pageNumbers,
    flatten: options.flatten,
    compress: options.compress,
    password: options.password,
    restrictions: options.removeRestrictions ? null : restrictions,
    encodeImage,
  });
}

function pickPages(source: MergeSource, pageCount: number): number[] {
  if (!source.pages) return Array.from({ length: pageCount }, (_, index) => index);
  checkPages(source.pages, pageCount, source.name);
  return [...source.pages];
}
