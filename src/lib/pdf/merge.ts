import { PDFDocument } from '@cantoo/pdf-lib';
import { PdfError } from './errors';
import { loadDocument } from './load';
import { pruneUnreachable } from './objects';
import { sanitizePages, type SanitizeReport } from './sanitize';
import type { PdfSource } from './types';

/** A merge input. Without `pages`, every page is used. */
export interface MergeSource extends PdfSource {
  /** Zero-based page indices to copy, in the order given. */
  readonly pages?: readonly number[] | undefined;
}

export interface MergeOptions {
  /** Title stored in the output document's metadata. */
  readonly title?: string;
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
): Promise<MergeResult> {
  if (sources.length === 0) {
    throw new PdfError('empty-input', 'No files to merge.');
  }

  const total = sources.length;
  const output = await PDFDocument.create();
  for (const [done, source] of sources.entries()) {
    onProgress({ stage: 'reading', done, total });
    const doc = await loadDocument(source.bytes, source.name, source.password);
    const pages = await output.copyPages(doc, pickPages(source, doc.getPageCount()));
    for (const page of pages) output.addPage(page);
  }
  onProgress({ stage: 'saving', done: total, total });

  const report = sanitizePages(output);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (options.title) output.setTitle(options.title);
  pruneUnreachable(output.context);

  return { bytes: await output.save(), report };
}

function pickPages(source: MergeSource, pageCount: number): number[] {
  if (!source.pages) return Array.from({ length: pageCount }, (_, index) => index);
  const valid = source.pages.every(
    (index) => Number.isInteger(index) && index >= 0 && index < pageCount,
  );
  if (source.pages.length === 0 || !valid) {
    throw new PdfError(
      'invalid-pages',
      `Some of the chosen pages aren’t in “${source.name}”.`,
      source.name,
    );
  }
  return [...source.pages];
}
