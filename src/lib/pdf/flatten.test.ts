import { PDFDocument, PDFHexString, PDFName, PDFString, type PDFPage } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf } from './index';
import { readFacts, renderPage, type Rendered } from './testing/pdfjs';

const SIZE = 200;

/** A note-style annotation whose appearance fills its bounding box with black. */
function addSquare(
  doc: PDFDocument,
  page: PDFPage,
  rect: number[],
  extra: Record<string, unknown> = {},
  bbox = [10, 10, 30, 30],
  matrix?: number[],
) {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = bbox;
  const appearance = doc.context.register(
    doc.context.stream(`0 g ${x1} ${y1} ${x2 - x1} ${y2 - y1} re f`, {
      BBox: bbox,
      ...(matrix ? { Matrix: matrix } : {}),
    }),
  );
  const ref = doc.context.register(
    doc.context.obj({
      Type: 'Annot',
      Subtype: 'Square',
      Rect: rect,
      AP: { N: appearance },
      ...extra,
    }),
  );
  page.node.addAnnot(ref);
  return ref;
}

/** True when the page pixel at PDF point (x, y) is dark. Pages render at scale 0.5. */
function darkAt(image: Rendered, x: number, y: number): boolean {
  const column = Math.floor(x / 2);
  const row = Math.floor((SIZE - y) / 2);
  const at = (row * image.width + column) * 4;
  return (image.data[at] ?? 255) < 100;
}

/** How many pixels inside PDF rectangle `[x1 y1 x2 y2]` aren't white. */
function inkInside(image: Rendered, [x1 = 0, y1 = 0, x2 = 0, y2 = 0]: number[]): number {
  let ink = 0;
  for (let y = y1; y < y2; y += 2) {
    for (let x = x1; x < x2; x += 2) {
      const at = (Math.floor((SIZE - y) / 2) * image.width + Math.floor(x / 2)) * 4;
      if ((image.data[at] ?? 255) < 200) ink++;
    }
  }
  return ink;
}

const flat = async (bytes: Uint8Array) =>
  (await mergePdfs([{ name: 'in.pdf', bytes }], { flatten: true })).bytes;

/** Remove the appearances of the named fields' widgets, and give them `value` if set. */
async function withoutAppearances(bytes: Uint8Array, names: string[], value?: string) {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  for (const fieldName of names) {
    const field = form.getField(fieldName);
    if (value !== undefined)
      field.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(value));
    for (const widget of field.acroField.getWidgets()) widget.dict.delete(PDFName.of('AP'));
  }
  return doc.save({ updateFieldAppearances: false });
}

describe('flatten', () => {
  it('draws an annotation into its rectangle, through its bounding box and matrix', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([SIZE, SIZE]);
    addSquare(doc, page, [100, 100, 140, 140]);
    // Scaled by its matrix to 40×40, then squeezed into a 20×20 rectangle.
    addSquare(doc, page, [20, 150, 40, 170], {}, [0, 0, 20, 20], [2, 0, 0, 2, 0, 0]);
    const bytes = await flat(await doc.save());

    const facts = await readFacts(bytes);
    expect(facts.pages[0]?.annotations).toEqual([]);
    const image = await renderPage(bytes, 0, { annotations: false });
    expect(darkAt(image, 120, 120)).toBe(true);
    expect(darkAt(image, 30, 160)).toBe(true);
    expect(darkAt(image, 20, 20)).toBe(false);
    expect(darkAt(image, 150, 150)).toBe(false);
    expect(darkAt(image, 50, 180)).toBe(false);
  });

  it('keeps links, drops pop-ups and hidden annotations, keeps notes it can’t draw', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([SIZE, SIZE]);
    const ctx = doc.context;
    page.node.addAnnot(
      ctx.register(
        ctx.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [0, 0, 10, 10],
          A: { S: 'URI', URI: PDFString.of('https://example.com/') },
        }),
      ),
    );
    page.node.addAnnot(
      ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Popup', Rect: [0, 0, 9, 9] })),
    );
    page.node.addAnnot(
      ctx.register(
        ctx.obj({
          Type: 'Annot',
          Subtype: 'Text',
          Rect: [50, 50, 70, 70],
          Contents: PDFString.of('hi'),
        }),
      ),
    );
    addSquare(doc, page, [100, 100, 140, 140], { F: 2 });
    const bytes = await flat(await doc.save());

    expect((await readFacts(bytes)).pages[0]?.annotations).toEqual(['Link', 'Text']);
    const image = await renderPage(bytes, 0, { annotations: false });
    expect(darkAt(image, 120, 120)).toBe(false);
  });

  it('puts field values on the page, drawing the ones that have no appearance', async () => {
    const created = await PDFDocument.create();
    const page = created.addPage([SIZE, SIZE]);
    const form = created.getForm();
    const name = form.createTextField('name');
    name.setText('Ann Smith');
    name.addToPage(page, { x: 10, y: 120, width: 150, height: 30 });
    const agree = form.createCheckBox('agree');
    agree.addToPage(page, { x: 10, y: 20, width: 40, height: 40 });
    agree.check();
    // Like a form filled by software that leaves drawing to the viewer.
    const bytes = await flat(await withoutAppearances(await created.save(), ['name', 'agree']));

    const facts = await readFacts(bytes);
    expect(facts.fields).toEqual([]);
    expect(facts.pages[0]?.annotations).toEqual([]);
    expect(facts.pages[0]?.text).toContain('Ann Smith');
    const image = await renderPage(bytes, 0, { annotations: false });
    // The tick drawn from the box's "on" appearance.
    expect(inkInside(image, [16, 26, 44, 54])).toBeGreaterThan(5);
    const saved = await PDFDocument.load(bytes);
    expect(saved.catalog.has(PDFName.of('AcroForm'))).toBe(false);
  });

  it('leaves fillable a field it can’t draw, and flattens the rest', async () => {
    const created = await PDFDocument.create();
    const page = created.addPage([SIZE, SIZE]);
    const form = created.getForm();
    form.createTextField('city').addToPage(page, { x: 10, y: 120, width: 150, height: 30 });
    form.createTextField('note').addToPage(page, { x: 10, y: 20, width: 150, height: 30 });
    form.getTextField('note').setText('Plain');
    // Helvetica can't show "Ł", so no appearance can be drawn for it.
    const bytes = await flat(await withoutAppearances(await created.save(), ['city'], 'Łódź'));

    const facts = await readFacts(bytes);
    expect(facts.fields).toEqual(['city']);
    expect(facts.pages[0]?.annotations).toEqual(['Widget']);
    expect(facts.pages[0]?.text).toContain('Plain');
  });

  it('leaves forms alone unless asked', async () => {
    const created = await PDFDocument.create();
    const page = created.addPage([SIZE, SIZE]);
    created.getForm().createTextField('name').addToPage(page, { x: 10, y: 10 });
    addSquare(created, page, [100, 100, 140, 140]);
    const source = { name: 'in.pdf', bytes: await created.save() };
    const { bytes } = await mergePdfs([source]);
    const facts = await readFacts(bytes);
    expect(facts.fields).toEqual(['name']);
    expect(facts.pages[0]?.annotations).toEqual(['Square', 'Widget']);

    const { files } = await splitPdf({ source, parts: [[0]], flatten: true });
    const part = await readFacts(files[0] ?? new Uint8Array());
    expect(part.fields).toEqual([]);
    expect(part.pages[0]?.annotations).toEqual([]);
  });
});
