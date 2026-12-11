import type { PDFRef } from '@cantoo/pdf-lib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, reportPdf, splitPdf } from './index';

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

/** The output's tag tree, as roles with the page index each element is on. */
async function tags(bytes: Uint8Array): Promise<string[] | null> {
  const doc = await PDFDocument.load(bytes);
  const root = doc.catalog.lookupMaybe(PDFName.of('StructTreeRoot'), PDFDict);
  if (!root) return null;
  const pages = doc.getPages().map((page) => page.ref.toString());
  const kids = root.lookup(PDFName.of('K'), PDFArray).asArray();
  return kids.map((kid) => {
    const element = doc.context.lookup(kid, PDFDict);
    const role = element.lookup(PDFName.of('S'), PDFName).decodeText();
    const page = pages.indexOf(String(element.get(PDFName.of('Pg'))));
    const kids = element.get(PDFName.of('K'));
    const links = kids instanceof PDFArray ? kids.size() : 0;
    return `${role}@${page}${role === 'P' ? '' : `:${links}`}`;
  });
}

describe('tag tree', () => {
  it('keeps the tags of one file saved whole, pointing at the new pages', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await taggedPdf(2) }]);
    // The link stays without its script; the attachment goes, and so does the tree's link to it.
    expect(await tags(bytes)).toEqual(['P@0', 'P@1', 'Link@1:1', 'Annot@1:0']);
    const report = await reportPdf({ name: 'out.pdf', bytes });
    expect(report).toMatchObject({ tagged: true, scripts: false, attachments: false });
    const doc = await PDFDocument.load(bytes);
    expect(doc.catalog.lookup(PDFName.of('MarkInfo'), PDFDict).get(PDFName.of('Marked'))).toBe(
      doc.context.obj(true),
    );
  });

  it('keeps them when pages are only turned', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(2), rotations: { 1: 90 } },
    ]);
    expect(await tags(bytes)).toEqual(['P@0', 'P@1', 'Link@1:1', 'Annot@1:0']);
  });

  it('drops them when pages are left out, reordered or repeated', async () => {
    for (const pages of [[0], [1, 0], [0, 1, 1], [0, -1, 1]]) {
      const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await taggedPdf(2), pages }]);
      expect(await tags(bytes), String(pages)).toBeNull();
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPages().some((page) => page.node.has(PDFName.of('StructParents')))).toBe(false);
    }
  });

  it('drops them when files are merged', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await taggedPdf(1) },
      { name: 'b.pdf', bytes: await taggedPdf(1) },
    ]);
    expect(await tags(bytes)).toBeNull();
    expect((await reportPdf({ name: 'out.pdf', bytes })).tagged).toBe(false);
  });

  it('keeps them in a split part that holds the whole file', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await taggedPdf(2) },
      parts: [[0, 1], [1]],
    });
    expect(await tags(files[0] ?? new Uint8Array())).toEqual([
      'P@0',
      'P@1',
      'Link@1:1',
      'Annot@1:0',
    ]);
    expect(await tags(files[1] ?? new Uint8Array())).toBeNull();
  });
});
