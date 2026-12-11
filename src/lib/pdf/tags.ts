import { PDFArray, PDFDict, PDFRef, type PDFDocument, type PDFObject } from '@cantoo/pdf-lib';
import { name } from './objects';

/** Structure elements followed down from the root; real trees are a few levels deep. */
const MAX_DEPTH = 64;

/**
 * Copy `doc`'s tag tree (`/StructTreeRoot`) into `output` with `copy`, the same copier that
 * copied its pages, so the tree points at the copies. Only valid when every page of `doc` was
 * copied once, in order: the tree describes the whole document.
 */
export function copyTags(
  doc: PDFDocument,
  output: PDFDocument,
  copy: <T extends PDFObject>(object: T) => T,
): void {
  const root = doc.catalog.get(name('StructTreeRoot'));
  if (!root) return;
  output.catalog.set(name('StructTreeRoot'), copy(root));
  output.catalog.set(name('MarkInfo'), output.context.obj({ Marked: true }));
}

/** Drop the tag tree: it can't describe pages taken from several files. */
export function dropTags(output: PDFDocument): void {
  output.catalog.delete(name('StructTreeRoot'));
  output.catalog.delete(name('MarkInfo'));
  for (const page of output.getPages()) page.node.delete(name('StructParents'));
}

/**
 * Remove the tree's links (`/OBJR`) to annotations no page holds any more: those the output
 * removed as unsafe, or drew into the page. Without this, the tree would keep a removed
 * annotation, and its actions, in the file.
 */
export function pruneTagLinks(output: PDFDocument): void {
  const root = output.catalog.lookupMaybe(name('StructTreeRoot'), PDFDict);
  // Pages copied without their tree keep numbers into a tree that isn't there.
  if (!root) return dropTags(output);
  const onPages = new Set<string>();
  for (const page of output.getPages()) {
    const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
    for (const annot of annots?.asArray() ?? []) {
      if (annot instanceof PDFRef) onPages.add(annot.toString());
    }
  }
  const keep = (kid: PDFObject): boolean => {
    const dict = output.context.lookup(kid);
    if (!(dict instanceof PDFDict) || dict.get(name('Type')) !== name('OBJR')) return true;
    const target = dict.get(name('Obj'));
    return target instanceof PDFRef && onPages.has(target.toString());
  };
  const seen = new Set<PDFDict>();
  const visit = (element: PDFDict, depth: number) => {
    if (seen.has(element) || depth > MAX_DEPTH) return;
    seen.add(element);
    const kids = element.get(name('K'));
    const resolved = kids === undefined ? undefined : output.context.lookup(kids);
    if (resolved instanceof PDFArray) {
      const items = resolved.asArray();
      const kept = items.filter(keep);
      if (kept.length !== items.length) {
        element.set(name('K'), output.context.obj(kept));
      }
      for (const item of kept) {
        const child = output.context.lookup(item);
        if (child instanceof PDFDict) visit(child, depth + 1);
      }
    } else if (resolved !== undefined && kids !== undefined) {
      if (!keep(kids)) element.delete(name('K'));
      else if (resolved instanceof PDFDict) visit(resolved, depth + 1);
    }
  };
  visit(root, 0);
}
