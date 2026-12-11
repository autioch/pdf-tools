import type { PDFObject, PDFRef } from '@cantoo/pdf-lib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFString } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, reportPdf, splitPdf } from './index';
import { makePdf } from './test-utils';

/**
 * A tagged PDF built in code: each page has a paragraph. The last one also has a link whose
 * action is JavaScript and an attached file, both linked from the tag tree (`/OBJR`).
 */
async function taggedPdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const ctx = doc.context;
  const rootRef = ctx.nextRef();
  const elements: PDFRef[] = [];
  const nums: (number | PDFRef | PDFArray)[] = [];
  for (let index = 0; index < pageCount; index++) {
    const page = doc.addPage([100 + index, 200]);
    page.node.set(PDFName.of('StructParents'), ctx.obj(index));
    const paragraph = ctx.register(
      ctx.obj({ Type: 'StructElem', S: 'P', P: rootRef, Pg: page.ref, K: 0 }),
    );
    elements.push(paragraph);
    nums.push(index, ctx.obj([paragraph]));
  }
  const last = doc.getPage(pageCount - 1);
  const link = ctx.register(
    ctx.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [0, 0, 10, 10],
      StructParent: pageCount,
      A: { S: 'JavaScript', JS: PDFString.of('app.alert(1)') },
    }),
  );
  const file = ctx.register(ctx.flateStream('secret', { Type: 'EmbeddedFile' }));
  const attachment = ctx.register(
    ctx.obj({
      Type: 'Annot',
      Subtype: 'FileAttachment',
      Rect: [20, 0, 30, 10],
      StructParent: pageCount + 1,
      FS: { Type: 'Filespec', F: PDFString.of('a.txt'), EF: { F: file } },
    }),
  );
  last.node.set(PDFName.of('Annots'), ctx.obj([link, attachment]));
  const element = (role: string, target: PDFRef) =>
    ctx.register(
      ctx.obj({
        Type: 'StructElem',
        S: role,
        P: rootRef,
        Pg: last.ref,
        K: [ctx.obj({ Type: 'OBJR', Obj: target, Pg: last.ref })],
      }),
    );
  const linkElement = element('Link', link);
  const attachmentElement = element('Annot', attachment);
  elements.push(linkElement, attachmentElement);
  nums.push(pageCount, linkElement, pageCount + 1, attachmentElement);
  ctx.assign(
    rootRef,
    ctx.obj({
      Type: 'StructTreeRoot',
      K: elements,
      ParentTree: ctx.obj({ Nums: nums }),
      ParentTreeNextKey: pageCount + 2,
    }),
  );
  doc.catalog.set(PDFName.of('StructTreeRoot'), rootRef);
  doc.catalog.set(PDFName.of('MarkInfo'), ctx.obj({ Marked: true }));
  return doc.save();
}

/**
 * The output's tag tree, depth first: each element as its role, the page it's on and, for
 * links and annotations, how many objects it links to. Checks the parent tree on the way:
 * every page's and annotation's number leads back to the elements that claim it.
 */
async function tags(bytes: Uint8Array): Promise<string[] | null> {
  const doc = await PDFDocument.load(bytes);
  const root = doc.catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict);
  if (!root) {
    const numbered = doc.getPages().some((page) => page.node.has(PDFName.of('StructParents')));
    expect(numbered, 'page numbers into a missing tree').toBe(false);
    return null;
  }
  const nums = root.lookup(PDFName.of('ParentTree'), PDFDict).lookup(PDFName.of('Nums'), PDFArray);
  const parents = new Map<number, PDFObject>();
  for (let index = 0; index < nums.size(); index += 2) {
    const key = nums.get(index);
    if (key instanceof PDFNumber) parents.set(key.asNumber(), nums.get(index + 1));
  }
  const pages = doc.getPages().map((page) => page.ref.toString());
  const lines: string[] = [];
  const visit = (value: PDFObject, depth: number) => {
    const element = doc.context.lookup(value);
    if (
      !(element instanceof PDFDict) ||
      element.get(PDFName.of('Type')) !== PDFName.of('StructElem')
    )
      return;
    const role = element.lookup(PDFName.of('S'), PDFName).decodeText();
    const page = pages.indexOf(String(element.get(PDFName.of('Pg'))));
    const raw = element.get(PDFName.of('K'));
    const kids = raw instanceof PDFArray ? raw.asArray() : raw === undefined ? [] : [raw];
    for (const kid of kids) {
      if (kid instanceof PDFNumber) {
        // The page's entry in the parent tree names this element for this content.
        const key = doc.getPage(page).node.get(PDFName.of('StructParents')) as PDFNumber;
        const list = doc.context.lookup(parents.get(key.asNumber()), PDFArray);
        expect(String(list.get(kid.asNumber()))).toBe(String(value));
      }
      const link = doc.context.lookup(kid);
      if (link instanceof PDFDict && link.get(PDFName.of('Type')) === PDFName.of('OBJR')) {
        const annotation = doc.context.lookup(link.get(PDFName.of('Obj')), PDFDict);
        const key = annotation.get(PDFName.of('StructParent')) as PDFNumber;
        expect(String(parents.get(key.asNumber()))).toBe(String(value));
      }
    }
    const links = role === 'Link' || role === 'Annot' ? `:${kids.length}` : '';
    const where = page >= 0 ? `@${page}` : '';
    lines.push(`${'  '.repeat(depth)}${role}${where}${links}`);
    for (const kid of kids) visit(kid, depth + 1);
  };
  visit(root.get(PDFName.of('K')) as PDFObject, 0);
  return lines;
}

// The link stays without its script; the attachment goes, and so does the tree's link to it.
const WHOLE = ['Document', '  P@0', '  P@1', '  Link@1:1', '  Annot@1:0'];

describe('tag tree', () => {
  it('keeps the tags of one file saved whole, pointing at the new pages', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await taggedPdf(2) }]);
    expect(await tags(bytes)).toEqual(WHOLE);
    const report = await reportPdf({ name: 'out.pdf', bytes });
    expect(report).toMatchObject({ tagged: true, scripts: false, attachments: false });
    const doc = await PDFDocument.load(bytes);
    expect(doc.catalog.lookup(PDFName.of('MarkInfo'), PDFDict).get(PDFName.of('Marked'))).toBe(
      doc.context.obj(true),
    );
  });

  it('keeps them when pages are turned', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(2), rotations: { 1: 90 } },
    ]);
    expect(await tags(bytes)).toEqual(WHOLE);
  });

  it('leaves out the elements of pages left out', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await taggedPdf(2), pages: [1] }]);
    expect(await tags(bytes)).toEqual(['Document', '  P@0', '  Link@0:1', '  Annot@0:0']);
  });

  it('reads reordered pages in their new order', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(2), pages: [1, 0] },
    ]);
    expect(await tags(bytes)).toEqual(['Document', '  P@0', '  Link@0:1', '  Annot@0:0', '  P@1']);
  });

  it('tags the first copy of a repeated page, and skips blank pages', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(2), pages: [0, -1, 1, 1] },
    ]);
    expect(await tags(bytes)).toEqual(['Document', '  P@0', '  P@2', '  Link@2:1', '  Annot@2:0']);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPage(3).node.has(PDFName.of('StructParents'))).toBe(false);
  });

  it('puts each tagged file in a part of its own, in its language', async () => {
    const polish = await PDFDocument.load(await taggedPdf(1));
    polish.setLanguage('pl');
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(1) },
      { name: 'b.pdf', bytes: await polish.save() },
    ]);
    expect(await tags(bytes)).toEqual([
      'Document',
      '  Part',
      '    P@0',
      '    Link@0:1',
      '    Annot@0:0',
      '  Part',
      '    P@1',
      '    Link@1:1',
      '    Annot@1:0',
    ]);
    const doc = await PDFDocument.load(bytes);
    const document = doc.context.lookup(
      doc.catalog.lookup(PDFName.of('StructTreeRoot'), PDFDict).get(PDFName.of('K')),
      PDFDict,
    );
    const parts = document.lookup(PDFName.of('K'), PDFArray).asArray();
    const languages = parts.map((part) =>
      doc.context.lookup(part, PDFDict).lookupMaybe(PDFName.of('Lang'), PDFString)?.decodeText(),
    );
    expect(languages).toEqual([undefined, 'pl']);
  });

  it('drops them when a file has none, so no page goes unread', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(1) },
      { name: 'b.pdf', bytes: await makePdf(1) },
    ]);
    expect(await tags(bytes)).toBeNull();
    expect((await reportPdf({ name: 'out.pdf', bytes })).tagged).toBe(false);
  });

  it('keeps the tags of each split part', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await taggedPdf(2) },
      parts: [[0, 1], [1]],
    });
    expect(await tags(files[0] ?? new Uint8Array())).toEqual(WHOLE);
    expect(await tags(files[1] ?? new Uint8Array())).toEqual([
      'Document',
      '  P@0',
      '  Link@0:1',
      '  Annot@0:0',
    ]);
  });
});
