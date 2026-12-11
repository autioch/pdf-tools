import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import type { PDFDict } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { inspectPdf, isOutOfMemory, PdfError } from './index';
import { describePageSize } from './page-sizes';
import { makeHostilePdf } from './test-utils';

const A4: [number, number] = [595.28, 841.89];
const LETTER: [number, number] = [612, 792];
// 1×1 red PNG
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

async function inspect(build: (doc: PDFDocument) => Promise<void> | void) {
  const doc = await PDFDocument.create();
  await build(doc);
  if (doc.getPageCount() === 0) doc.addPage(A4);
  return inspectPdf({ name: 'test.pdf', bytes: await doc.save() });
}

describe('inspectPdf', () => {
  it('reads metadata and version', async () => {
    const created = new Date('2024-03-01T10:00:00Z');
    const info = await inspect((doc) => {
      doc.setTitle('Quarterly report');
      doc.setAuthor('Ann Smith');
      doc.setCreator('Word');
      doc.setCreationDate(created);
    });
    expect(info.metadata).toMatchObject({
      title: 'Quarterly report',
      author: 'Ann Smith',
      creator: 'Word',
      created: created.toISOString(),
      subject: null,
    });
    expect(info.version).toBe('1.7');
  });

  it('groups page sizes, most common first', async () => {
    const info = await inspect((doc) => {
      doc.addPage(A4);
      doc.addPage(A4);
      doc.addPage([LETTER[1], LETTER[0]]);
    });
    expect(info.pageCount).toBe(3);
    expect(info.pageSizes).toEqual([
      { name: 'A4', orientation: 'portrait', widthMm: 210, heightMm: 297, count: 2 },
      { name: 'Letter', orientation: 'landscape', widthMm: 279, heightMm: 216, count: 1 },
    ]);
  });

  it('gives the first page’s size as displayed, rotation applied', async () => {
    const info = await inspect((doc) => {
      doc.addPage([LETTER[1], LETTER[0]]).setRotation(degrees(90));
      doc.addPage(A4);
    });
    expect(info.firstPage).toEqual({ width: LETTER[0], height: LETTER[1] });
  });

  it('extracts the first words of text', async () => {
    const info = await inspect(async (doc) => {
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const page = doc.addPage(A4);
      page.drawText('Invoice 2024/03', { x: 50, y: 800, font });
      page.drawText('Café “Mozart”, Vienna', { x: 50, y: 780, font });
    });
    expect(info.excerpt).toBe('Invoice 2024/03 Café “Mozart”, Vienna');
  });

  it('reads text drawn inside forms, as OCR layers are', async () => {
    const layer = await PDFDocument.create();
    const font = await layer.embedFont(StandardFonts.Helvetica);
    layer.addPage(A4).drawText('Scanned receipt 42', { x: 50, y: 800, font });
    const bytes = await layer.save();
    const info = await inspect(async (doc) => {
      const [form] = await doc.embedPdf(bytes, [0]);
      if (form) doc.addPage(A4).drawPage(form);
    });
    expect(info.excerpt).toBe('Scanned receipt 42');
  });

  it('stops following forms that draw themselves', async () => {
    const info = await inspect(async (doc) => {
      const page = doc.addPage(A4);
      const ctx = doc.context;
      const ref = ctx.nextRef();
      const resources = ctx.obj({ XObject: { Me: ref } });
      const loop = ctx.flateStream('/Me Do /Me Do /Me Do /Me Do', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 10, 10],
        Resources: resources,
      });
      ctx.assign(ref, loop);
      page.node.setXObject(PDFName.of('Me'), ref);
      const content = ctx.flateStream('/Me Do');
      page.node.addContentStream(ctx.register(content));
    });
    expect(info.excerpt).toBeNull();
  });

  it('returns no excerpt for pages without text', async () => {
    const info = await inspect((doc) => {
      doc.addPage(A4).drawRectangle({ x: 10, y: 10, width: 100, height: 100 });
    });
    expect(info.excerpt).toBeNull();
  });

  it('attributes size to images and counts them', async () => {
    const info = await inspect(async (doc) => {
      const image = await doc.embedPng(PNG);
      doc.addPage(A4).drawImage(image, { x: 0, y: 0, width: 50, height: 50 });
    });
    expect(info.imageCount).toBe(1);
    expect(info.size.images).toBeGreaterThan(0);
    const { images, fonts, content, attachments, metadata, other, total } = info.size;
    expect(images + fonts + content + attachments + metadata + other).toBe(total);
  });

  it('splits attachments and XMP metadata out of the rest', async () => {
    const info = await inspect(async (doc) => {
      doc.addPage(A4);
      await doc.attach(new Uint8Array(3000).fill(65), 'notes.txt');
      const xmp = doc.context.stream(`<x:xmpmeta>${' '.repeat(2000)}</x:xmpmeta>`, {
        Type: 'Metadata',
        Subtype: 'XML',
      });
      doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmp));
    });
    const { images, fonts, content, attachments, metadata, other, total } = info.size;
    expect(attachments).toBeGreaterThan(0);
    expect(metadata).toBeGreaterThan(2000);
    expect(images + fonts + content + attachments + metadata + other).toBe(total);
  });

  it('detects form fields, bookmarks, JavaScript, attachments, tags and language', async () => {
    const plain = await inspect(() => undefined);
    expect(plain.features).toEqual({
      formFields: 0,
      links: 0,
      bookmarks: false,
      javascript: false,
      attachments: false,
      riskyActions: false,
      signed: false,
      tagged: false,
      language: null,
    });

    const rich = await inspect(async (doc) => {
      const page = doc.addPage(A4);
      doc.getForm().createTextField('name').addToPage(page, { x: 10, y: 10 });
      const ctx = doc.context;
      const outlines = ctx.obj({ Type: 'Outlines' });
      const item = ctx.register(
        ctx.obj({ Title: PDFString.of('Intro'), Parent: ctx.register(outlines) }),
      );
      outlines.set(PDFName.of('First'), item);
      outlines.set(PDFName.of('Last'), item);
      doc.catalog.set(PDFName.of('Outlines'), ctx.register(outlines));
      doc.catalog.set(
        PDFName.of('OpenAction'),
        ctx.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(1)') }),
      );
      await doc.attach(new TextEncoder().encode('hello'), 'notes.txt');
      const paragraph = ctx.register(ctx.obj({ Type: 'StructElem', S: 'P' }));
      doc.catalog.set(
        PDFName.of('StructTreeRoot'),
        ctx.obj({ Type: 'StructTreeRoot', K: paragraph }),
      );
      doc.setLanguage('pl-PL');
    });
    expect(rich.features).toEqual({
      formFields: 1,
      links: 0,
      bookmarks: true,
      javascript: true,
      attachments: true,
      riskyActions: false,
      signed: false,
      tagged: true,
      language: 'pl-PL',
    });
  });

  it('calls an empty structure tree untagged', async () => {
    const info = await inspect((doc) => {
      doc.addPage(A4);
      doc.catalog.set(PDFName.of('StructTreeRoot'), doc.context.obj({ Type: 'StructTreeRoot' }));
    });
    expect(info.features.tagged).toBe(false);
  });

  it('counts form fields once each, and only links to web addresses', async () => {
    const info = await inspect((doc) => {
      const page = doc.addPage(A4);
      const form = doc.getForm();
      form.createTextField('person.name').addToPage(page, { x: 10, y: 10 });
      form.createTextField('person.email').addToPage(page, { x: 10, y: 40 });
      const choice = form.createRadioGroup('choice');
      choice.addOptionToPage('yes', page, { x: 10, y: 70 });
      choice.addOptionToPage('no', page, { x: 40, y: 70 });
      const ctx = doc.context;
      const link = (action: PDFDict) =>
        ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], A: action }));
      const annots = page.node.Annots();
      annots?.push(link(ctx.obj({ S: 'URI', URI: PDFString.of('https://example.com') })));
      annots?.push(link(ctx.obj({ S: 'URI', URI: PDFString.of('https://example.org') })));
      annots?.push(link(ctx.obj({ S: 'GoTo', D: [page.ref, 'Fit'] })));
    });
    expect(info.features).toMatchObject({ formFields: 3, links: 2, riskyActions: false });
  });

  it('flags launch and submit actions but not other uses of /S', async () => {
    const hostile = await inspectPdf({ name: 'h.pdf', bytes: await makeHostilePdf() });
    expect(hostile.features.riskyActions).toBe(true);
    const masked = await inspect((doc) => {
      const page = doc.addPage(A4);
      page.node.set(PDFName.of('Group'), doc.context.obj({ S: 'Transparency' }));
    });
    expect(masked.features.riskyActions).toBe(false);
  });
});

describe('describePageSize', () => {
  it.each([
    [595.28, 841.89, 'A4', 'portrait'],
    [841.89, 595.28, 'A4', 'landscape'],
    [612, 1008, 'Legal', 'portrait'],
    [500, 500, null, 'square'],
    [300, 700, null, 'portrait'],
  ] as const)('%d×%d pt → %s %s', (w, h, expectedName, orientation) => {
    expect(describePageSize(w, h)).toMatchObject({ name: expectedName, orientation });
  });
});

describe('hostile structure', () => {
  it('survives absurdly deep nesting without overflowing the stack', async () => {
    const deep = '['.repeat(10_000) + ']'.repeat(10_000);
    const text = [
      '%PDF-1.7',
      '1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj',
      '2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj',
      `3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]/Deep ${deep}>> endobj`,
      'trailer <</Root 1 0 R>>',
      '%%EOF',
    ].join('\n');
    const result = inspectPdf({ name: 'deep.pdf', bytes: new TextEncoder().encode(text) }).then(
      (info) => info.pageCount,
      (error: unknown) => (error instanceof PdfError ? error.code : 'crash'),
    );
    // pdf-lib may skip the broken object (0 pages) or reject the file; either way, no crash.
    expect([0, 1, 'invalid']).toContain(await result);
  });
});

describe('isOutOfMemory', () => {
  it('tells allocation failures from stack overflows', () => {
    expect(isOutOfMemory(new RangeError('Array buffer allocation failed'))).toBe(true);
    expect(isOutOfMemory(new RangeError('Maximum call stack size exceeded'))).toBe(false);
    expect(isOutOfMemory(new Error('nope'))).toBe(false);
  });
});
