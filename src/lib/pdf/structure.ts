import type { PDFDocument, PDFPage, PDFRef } from '@cantoo/pdf-lib';
import { collectForm, writeForm, type CopiedForm } from './forms';
import { readLanguage } from './metadata';
import { readOutline, writeOutline, type OutlineEntry } from './outline';

/** What one source brings to the output besides its pages: bookmarks, form fields, language. */
export interface SourceStructure {
  readonly name: string;
  readonly firstPage: PDFRef | undefined;
  readonly outline: readonly OutlineEntry[];
  readonly form: CopiedForm;
  readonly language: string | null;
}

/**
 * Read the bookmarks and form fields of `doc` that still make sense after copying its pages
 * `indices` into `output` as `pages`. Bookmarks to pages that weren't copied are dropped.
 */
export function readStructure(
  name: string,
  doc: PDFDocument,
  output: PDFDocument,
  indices: readonly number[],
  pages: readonly PDFPage[],
): SourceStructure {
  const sourcePages = doc.getPages();
  const map = new Map<string, PDFRef>();
  indices.forEach((index, position) => {
    const source = sourcePages[index];
    const copy = pages[position];
    // A page picked twice: bookmarks go to its first copy.
    if (source && copy && !map.has(source.ref.toString())) map.set(source.ref.toString(), copy.ref);
  });
  return {
    name,
    firstPage: pages[0]?.ref,
    outline: readOutline(doc, map),
    form: collectForm(doc, output, pages),
    language: readLanguage(doc),
  };
}

/**
 * Write the bookmarks, form fields and shared language of every source into `output`. With
 * several sources, each file gets a top-level bookmark holding its own; with one, its bookmarks
 * stay as they were.
 */
export function writeStructure(output: PDFDocument, sources: readonly SourceStructure[]): void {
  const [only] = sources;
  if (sources.length === 1 && only) {
    writeOutline(output, only.outline);
  } else if (sources.some((source) => source.outline.length > 0)) {
    writeOutline(
      output,
      sources.map((source) => ({
        title: source.name,
        page: source.firstPage ?? null,
        view: [],
        children: source.outline,
      })),
    );
  }
  writeForm(
    output,
    sources.map((source) => source.form),
  );
  // A screen reader reads the whole file in this language, so it's set only when the sources
  // that name one agree. Sources without one (images, scans) don't change the answer.
  const languages = new Set(sources.map((source) => source.language?.toLowerCase()));
  languages.delete(undefined);
  const named = sources.find((source) => source.language)?.language;
  if (languages.size === 1 && named) output.setLanguage(named);
}
