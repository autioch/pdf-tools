import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { readLanguage } from './metadata';
import { name } from './objects';

/** Copies an object from a source into the output, the way its pages were copied. */
export type CopyObject = <T extends PDFObject>(object: T) => T;

/** Structure elements followed down from the root; real trees are a few levels deep. */
const MAX_DEPTH = 64;

/**
 * Element entries carried over. Everything else is left out: `/P` and `/K` are rebuilt, and
 * `/Ref`, `/AF` or `/ID` would pull in elements, files or names the new tree doesn't have.
 */
const KEPT_KEYS = ['S', 'T', 'Lang', 'Alt', 'E', 'ActualText', 'A', 'C', 'R'];

/** A rebuilt element and the first output page it touches, for reading order. */
interface Built {
  readonly ref: PDFRef;
  readonly first: number;
}

/**
 * Builds the output's tag tree from the tag trees of its sources: one `Document` holding each
 * file's elements (in a `Part` per file when there are several), without the elements of
 * pages left out, and a fresh `/ParentTree`. Tags are kept only when every source is tagged:
 * a screen reader that follows the tags skips whatever has none.
 */
export interface TagBuilder {
  /**
   * Rebuild `doc`'s tags for its pages copied as `pages` (`indices[i]` → `pages[i]`, -1 for a
   * blank page), copying values with `copy`, the copier that copied the pages.
   */
  add(
    name: string,
    doc: PDFDocument,
    indices: readonly number[],
    pages: readonly PDFPage[],
    copy: CopyObject,
  ): void;
  /** Write the tree, or remove every trace of tags when a source had none. */
  finish(): void;
}

export function createTagBuilder(output: PDFDocument): TagBuilder {
  const ctx = output.context;
  const parts: { name: string; language: string | null; tops: Built[] }[] = [];
  let allTagged = true;
  /** For each output page (by ref), the element that owns each marked-content id on it. */
  const owners = new Map<string, Map<number, PDFRef>>();
  /** Annotations the tree links to, and the element linking them. */
  const linked: [annotation: PDFRef, element: PDFRef][] = [];
  // Role and class names each file defines, merged by name.
  const maps = [
    [new Map<string, PDFObject>(), 'RoleMap'],
    [new Map<string, PDFObject>(), 'ClassMap'],
  ] as const;

  const own = (page: PDFPage, mcid: number, element: PDFRef) => {
    const key = page.ref.toString();
    const ids = owners.get(key) ?? new Map<number, PDFRef>();
    ids.set(mcid, element);
    owners.set(key, ids);
  };

  return {
    add(fileName, doc, indices, pages, copy) {
      const root = doc.catalog.lookupMaybe(name('StructTreeRoot'), PDFDict);
      if (!root?.has(name('K'))) {
        // Blank pages hold nothing to tag; any other untagged page drops the tags.
        if (indices.some((index) => index !== -1)) allTagged = false;
        return;
      }
      // Each source page's first copy, and its place in this source's output pages.
      const sourcePages = doc.getPages();
      const kept = new Map<string, { page: PDFPage; position: number }>();
      indices.forEach((index, position) => {
        const source = sourcePages[index];
        const page = pages[position];
        if (source && page && !kept.has(source.ref.toString())) {
          kept.set(source.ref.toString(), { page, position });
        }
      });
      const target = (value: PDFObject | undefined) =>
        value instanceof PDFRef ? kept.get(value.toString()) : undefined;

      const seen = new Set<PDFDict>();
      const rebuild = (
        value: PDFObject,
        inheritedPage: PDFObject | undefined,
        depth: number,
      ): Built | undefined => {
        const element = doc.context.lookup(value);
        if (!(element instanceof PDFDict) || seen.has(element) || depth > MAX_DEPTH)
          return undefined;
        seen.add(element);
        const pageRef = element.get(name('Pg')) ?? inheritedPage;
        const ref = ctx.nextRef();
        const kids: PDFObject[] = [];
        let first = Number.POSITIVE_INFINITY;
        const at = (position: number) => {
          first = Math.min(first, position);
        };
        const rawKids = element.get(name('K'));
        const resolvedKids = rawKids === undefined ? undefined : doc.context.lookup(rawKids);
        const list =
          resolvedKids instanceof PDFArray
            ? resolvedKids.asArray()
            : rawKids === undefined
              ? []
              : [rawKids];
        for (const kid of list) {
          const resolved = doc.context.lookup(kid);
          if (resolved instanceof PDFNumber) {
            const copied = target(pageRef);
            if (!copied) continue;
            own(copied.page, resolved.asNumber(), ref);
            kids.push(PDFNumber.of(resolved.asNumber()));
            at(copied.position);
          } else if (resolved instanceof PDFDict && resolved.get(name('Type')) === name('MCR')) {
            const copied = target(resolved.get(name('Pg')) ?? pageRef);
            const mcid = resolved.get(name('MCID'));
            // Content inside a form XObject (`/Stm`) has numbers of its own; it's left untagged.
            if (!copied || !(mcid instanceof PDFNumber) || resolved.has(name('Stm'))) continue;
            own(copied.page, mcid.asNumber(), ref);
            kids.push(ctx.obj({ Type: 'MCR', Pg: copied.page.ref, MCID: mcid.asNumber() }));
            at(copied.position);
          } else if (resolved instanceof PDFDict && resolved.get(name('Type')) === name('OBJR')) {
            const copied = target(resolved.get(name('Pg')) ?? pageRef);
            const object = resolved.get(name('Obj'));
            if (!copied || !(object instanceof PDFRef)) continue;
            const annotation = copy(object);
            linked.push([annotation, ref]);
            kids.push(ctx.obj({ Type: 'OBJR', Obj: annotation, Pg: copied.page.ref }));
            at(copied.position);
          } else {
            const child = rebuild(kid, pageRef, depth + 1);
            if (!child) continue;
            kids.push(child.ref);
            at(child.first);
          }
        }
        if (kids.length === 0) return undefined;
        const rebuilt = ctx.obj({ Type: 'StructElem' });
        for (const key of KEPT_KEYS) {
          const entry = element.get(name(key));
          if (entry !== undefined) rebuilt.set(name(key), copy(entry));
        }
        const ownPage = target(element.get(name('Pg')));
        if (ownPage) rebuilt.set(name('Pg'), ownPage.page.ref);
        rebuilt.set(name('K'), kids.length === 1 && kids[0] ? kids[0] : ctx.obj(kids));
        for (const kid of kids) {
          const child = ctx.lookup(kid);
          if (child instanceof PDFDict && child.get(name('Type')) === name('StructElem')) {
            child.set(name('P'), ref);
          }
        }
        ctx.assign(ref, rebuilt);
        return { ref, first };
      };

      // A file's own `Document` element is unwrapped: the output has one.
      let tops = [root.get(name('K'))].flatMap(function expand(value): PDFObject[] {
        const resolved = value === undefined ? undefined : doc.context.lookup(value);
        if (resolved instanceof PDFArray) return resolved.asArray().flatMap(expand);
        return value === undefined ? [] : [value];
      });
      const [only] = tops;
      const onlyElement = only === undefined ? undefined : doc.context.lookup(only);
      if (
        tops.length === 1 &&
        onlyElement instanceof PDFDict &&
        onlyElement.get(name('S')) === name('Document')
      ) {
        tops = (() => {
          const kids = onlyElement.get(name('K'));
          const resolved = kids === undefined ? undefined : doc.context.lookup(kids);
          return resolved instanceof PDFArray
            ? resolved.asArray()
            : kids === undefined
              ? []
              : [kids];
        })();
      }
      // Reading order follows the new page order: elements sort by the first page they're on.
      const built = tops
        .map((top) => rebuild(top, undefined, 0))
        .filter((top): top is Built => top !== undefined)
        .sort((a, b) => a.first - b.first);
      parts.push({ name: fileName, language: readLanguage(doc), tops: built });

      for (const [map, key] of maps) {
        const dict = root.lookupMaybe(name(key), PDFDict);
        for (const [entry, value] of dict?.entries() ?? []) {
          // Two files may give a role different meanings; the first one's stands.
          if (!map.has(entry.decodeText())) map.set(entry.decodeText(), copy(value));
        }
      }
    },

    finish() {
      if (!allTagged || parts.length === 0) {
        dropTags(output);
        return;
      }
      const rootRef = ctx.nextRef();
      const documentRef = ctx.nextRef();
      const tops: PDFRef[] = [];
      if (parts.length === 1) {
        tops.push(...(parts[0]?.tops.map((top) => top.ref) ?? []));
      } else {
        for (const part of parts) {
          if (part.tops.length === 0) continue;
          const partRef = ctx.register(
            ctx.obj({
              Type: 'StructElem',
              S: 'Part',
              T: PDFString.of(part.name),
              P: documentRef,
              K: part.tops.map((top) => top.ref),
            }),
          );
          const partDict = ctx.lookup(partRef, PDFDict);
          // The file's language travels with its part, whatever the whole file says.
          if (part.language) partDict.set(name('Lang'), PDFString.of(part.language));
          for (const top of part.tops) ctx.lookup(top.ref, PDFDict).set(name('P'), partRef);
          tops.push(partRef);
        }
      }
      if (parts.length === 1) {
        for (const top of tops) ctx.lookup(top, PDFDict).set(name('P'), documentRef);
      }
      ctx.assign(documentRef, ctx.obj({ Type: 'StructElem', S: 'Document', P: rootRef, K: tops }));

      const nums: PDFObject[] = [];
      let next = 0;
      for (const page of output.getPages()) {
        const ids = owners.get(page.ref.toString());
        if (!ids) {
          page.node.delete(name('StructParents'));
          continue;
        }
        const length = Math.max(...ids.keys()) + 1;
        const list = Array.from({ length }, (_, mcid) => ids.get(mcid) ?? ctx.obj(null));
        page.node.set(name('StructParents'), ctx.obj(next));
        nums.push(ctx.obj(next), ctx.obj(list));
        next += 1;
      }
      for (const [annotation, element] of linked) {
        const dict = ctx.lookup(annotation);
        if (!(dict instanceof PDFDict)) continue;
        dict.set(name('StructParent'), ctx.obj(next));
        nums.push(ctx.obj(next), element);
        next += 1;
      }
      const root = ctx.obj({
        Type: 'StructTreeRoot',
        K: documentRef,
        ParentTree: ctx.obj({ Nums: nums }),
        ParentTreeNextKey: next,
      });
      for (const [map, key] of maps) {
        if (map.size === 0) continue;
        const dict = ctx.obj({});
        for (const [entry, value] of map) dict.set(PDFName.of(entry), value);
        root.set(name(key), dict);
      }
      ctx.assign(rootRef, root);
      output.catalog.set(name('StructTreeRoot'), rootRef);
      output.catalog.set(name('MarkInfo'), ctx.obj({ Marked: true }));
    },
  };
}

/** Remove every trace of tags: the tree, the marked flag and the pages' numbers into it. */
function dropTags(output: PDFDocument): void {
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
  if (!root) return;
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
