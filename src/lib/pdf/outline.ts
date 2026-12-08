import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';

/** A bookmark pointing into the output: a page there, plus the view (`/XYZ 0 800 null`…). */
export interface OutlineEntry {
  readonly title: string;
  readonly page: PDFRef | null;
  readonly view: readonly PDFObject[];
  readonly children: readonly OutlineEntry[];
}

/** Real outlines are a few levels deep; a crafted file could loop or nest without end. */
const MAX_DEPTH = 32;
const MAX_ENTRIES = 10_000;

const text = (value: PDFObject | undefined): string =>
  value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : '';

/** Look `key` up in a name tree (`/Names` pairs, `/Kids` subtrees). */
function nameTreeLookup(node: PDFDict | undefined, key: string, depth = 0): PDFObject | undefined {
  if (!node || depth > MAX_DEPTH) return undefined;
  const names = node.lookup(PDFName.of('Names'));
  if (names instanceof PDFArray) {
    for (let i = 0; i + 1 < names.size(); i += 2) {
      if (text(names.lookup(i)) === key) return names.lookup(i + 1);
    }
  }
  const kids = node.lookup(PDFName.of('Kids'));
  if (!(kids instanceof PDFArray)) return undefined;
  for (let i = 0; i < kids.size(); i++) {
    const kid = kids.lookup(i);
    const found = kid instanceof PDFDict ? nameTreeLookup(kid, key, depth + 1) : undefined;
    if (found) return found;
  }
  return undefined;
}

/** A destination as an array `[page /View …]`, following named destinations. */
function destination(doc: PDFDocument, value: PDFObject | undefined): PDFArray | undefined {
  let dest = value instanceof PDFRef ? doc.context.lookup(value) : value;
  if (dest instanceof PDFName) {
    dest = doc.catalog.lookupMaybe(PDFName.of('Dests'), PDFDict)?.lookup(dest);
  } else if (dest instanceof PDFString || dest instanceof PDFHexString) {
    const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
    dest = nameTreeLookup(names?.lookupMaybe(PDFName.of('Dests'), PDFDict), dest.decodeText());
  }
  // Named destinations may be wrapped: `<< /D [page /Fit] >>`.
  if (dest instanceof PDFDict) dest = dest.lookup(PDFName.of('D'));
  return dest instanceof PDFArray ? dest : undefined;
}

/** Where an outline item goes: its `/Dest`, or a `/GoTo` action's `/D`. */
function itemDestination(doc: PDFDocument, item: PDFDict): PDFArray | undefined {
  if (item.has(PDFName.of('Dest'))) return destination(doc, item.get(PDFName.of('Dest')));
  const action = item.lookup(PDFName.of('A'));
  if (action instanceof PDFDict && action.get(PDFName.of('S')) === PDFName.of('GoTo')) {
    return destination(doc, action.get(PDFName.of('D')));
  }
  return undefined;
}

/**
 * Read `doc`'s bookmarks, pointed at output pages through `pages` (source page ref → output page
 * ref). Bookmarks to pages that weren't copied are dropped; their children move up a level.
 */
export function readOutline(doc: PDFDocument, pages: ReadonlyMap<string, PDFRef>): OutlineEntry[] {
  const seen = new Set<string>();
  const walk = (first: PDFObject | undefined, depth: number): OutlineEntry[] => {
    const entries: OutlineEntry[] = [];
    let ref = first;
    while (ref instanceof PDFRef && depth < MAX_DEPTH && seen.size < MAX_ENTRIES) {
      if (seen.has(ref.toString())) break;
      seen.add(ref.toString());
      const item = doc.context.lookup(ref);
      if (!(item instanceof PDFDict)) break;
      const children = walk(item.get(PDFName.of('First')), depth + 1);
      const dest = itemDestination(doc, item);
      const target = dest?.get(0);
      const page = target instanceof PDFRef ? (pages.get(target.toString()) ?? null) : null;
      if (page) {
        const view = dest ? dest.asArray().slice(1) : [];
        entries.push({ title: text(item.lookup(PDFName.of('Title'))), page, view, children });
      } else {
        entries.push(...children);
      }
      ref = item.get(PDFName.of('Next'));
    }
    return entries;
  };
  const root = doc.catalog.lookup(PDFName.of('Outlines'));
  return root instanceof PDFDict ? walk(root.get(PDFName.of('First')), 0) : [];
}

function writeLevel(
  context: PDFContext,
  parent: PDFRef,
  entries: readonly OutlineEntry[],
): { first: PDFRef; last: PDFRef } | undefined {
  const refs = entries.map(() => context.nextRef());
  entries.forEach((entry, index) => {
    const ref = refs[index];
    if (!ref) return;
    const dict = context.obj({ Title: PDFHexString.fromText(entry.title), Parent: parent });
    const prev = refs[index - 1];
    const next = refs[index + 1];
    if (prev) dict.set(PDFName.of('Prev'), prev);
    if (next) dict.set(PDFName.of('Next'), next);
    if (entry.page) {
      const view = entry.view.length > 0 ? entry.view : [PDFName.of('Fit')];
      dict.set(PDFName.of('Dest'), context.obj([entry.page, ...view]));
    }
    const children = writeLevel(context, ref, entry.children);
    if (children) {
      dict.set(PDFName.of('First'), children.first);
      dict.set(PDFName.of('Last'), children.last);
      // Negative: the entry starts collapsed.
      dict.set(PDFName.of('Count'), context.obj(-entry.children.length));
    }
    context.assign(ref, dict);
  });
  const [first] = refs;
  const last = refs.at(-1);
  return first && last ? { first, last } : undefined;
}

/** Give `doc` an outline made of `entries`, replacing any it has. Does nothing for none. */
export function writeOutline(doc: PDFDocument, entries: readonly OutlineEntry[]): void {
  if (entries.length === 0) return;
  const root = doc.context.nextRef();
  const level = writeLevel(doc.context, root, entries);
  if (!level) return;
  doc.context.assign(
    root,
    doc.context.obj({
      Type: 'Outlines',
      First: level.first,
      Last: level.last,
      Count: entries.length,
    }),
  );
  doc.catalog.set(PDFName.of('Outlines'), root);
}
