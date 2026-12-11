import { PDFDocument } from '@cantoo/pdf-lib';
import { appendPages, checkPages, finishDocument } from './build';
import { PdfError } from './errors';
import { addStamp } from './stamp';
import { loadDocument } from './load';
import type { MergeOptions, MergeSource, WorkerTools } from './merge';
import type { SanitizeReport } from './sanitize';
import { readStructure, writeStructure } from './structure';
import { createTagBuilder } from './tags';

/** One file cut into several new PDFs. */
export interface SplitInput {
  /** The file; its `pages` list is ignored, `parts` says which pages go where. */
  readonly source: MergeSource;
  /** Zero-based page indices for each output file, in order. */
  readonly parts: readonly (readonly number[])[];
  /** Re-encode large images in every part. */
  readonly compress?: MergeOptions['compress'];
  /** Encrypt every part so it opens only with this password. */
  readonly password?: MergeOptions['password'];
  /** Leave out the source's limits on printing, copying…; kept by default. */
  readonly removeRestrictions?: MergeOptions['removeRestrictions'];
  /** Title for the parts, each stored as "title (part n)"; none when empty. */
  readonly title?: string | undefined;
  /** Number of the first part in `title`, for parts of several files in one batch (default 1). */
  readonly firstPart?: number | undefined;
  /** Author stored in every part. */
  readonly author?: MergeOptions['author'];
  /** Fit every page of each part to this paper size. */
  readonly pageSize?: MergeOptions['pageSize'];
  /** Add or trim margins on every part's pages. */
  readonly margins?: MergeOptions['margins'];
  /** Number each part's pages from 1 at this spot. */
  readonly pageNumbers?: MergeOptions['pageNumbers'];
  /** Lay this text over every part's pages. */
  readonly watermark?: MergeOptions['watermark'];
  /** Draw form fields and annotations (except links) into every part's pages. */
  readonly flatten?: MergeOptions['flatten'];
}

export interface SplitResult {
  /** One PDF per part, in the order of `parts`. */
  readonly files: Uint8Array[];
  /** Active content left out, added up over all parts. */
  readonly report: SanitizeReport;
}

/**
 * Save each part of `source` as its own PDF without active content.
 * Throws {@link PdfError} if there are no parts, the file can't be read, or a part is empty or
 * points outside the document.
 */
export async function splitPdf(
  {
    source,
    parts,
    compress,
    password,
    removeRestrictions,
    title,
    firstPart = 1,
    author,
    pageSize,
    margins,
    pageNumbers,
    watermark,
    flatten,
  }: SplitInput,
  { encodeImage, drawText }: WorkerTools = {},
): Promise<SplitResult> {
  if (parts.length === 0) throw new PdfError('empty-input', 'No pages to save.');
  const { doc, restrictions } = await loadDocument(source.bytes, source.name, source.password);
  for (const part of parts) checkPages(part, doc.getPageCount(), source.name);

  const files: Uint8Array[] = [];
  let report: SanitizeReport = { scripts: 0, launches: 0, submits: 0, attachments: 0, other: 0 };
  for (const [index, part] of parts.entries()) {
    const output = await PDFDocument.create();
    const { pages, copy } = await appendPages(output, doc, part, source.rotations);
    const tags = createTagBuilder(output);
    tags.add(source.name, doc, part, pages, copy);
    tags.finish();
    if (source.stamp) await addStamp(output, source.stamp, part, pages);
    writeStructure(output, [readStructure(source.name, doc, output, part, pages)]);
    const result = await finishDocument(output, {
      title: title ? `${title} (part ${firstPart + index})` : undefined,
      author,
      pageSize,
      margins,
      pageNumbers,
      watermark,
      drawText,
      flatten,
      compress,
      encodeImage,
      password,
      restrictions: removeRestrictions ? null : restrictions,
    });
    files.push(result.bytes);
    report = addReports(report, result.report);
  }
  return { files, report };
}

function addReports(a: SanitizeReport, b: SanitizeReport): SanitizeReport {
  return {
    scripts: a.scripts + b.scripts,
    launches: a.launches + b.launches,
    submits: a.submits + b.submits,
    attachments: a.attachments + b.attachments,
    other: a.other + b.other,
  };
}
