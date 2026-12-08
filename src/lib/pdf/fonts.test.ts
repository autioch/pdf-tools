import { PDFDict, PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { inspectPdf, mergePdfs } from './index';

/**
 * A page of text in Helvetica, with a font file attached as if the font were embedded (a real
 * Helvetica program isn't needed: viewers fall back to the built-in one anyway).
 */
async function pdfWithEmbedded(fontName: string, fileBytes = 30_000) {
  const created = await PDFDocument.create();
  const font = await created.embedFont(StandardFonts.Helvetica);
  created.addPage([300, 200]).drawText('Hello from Helvetica', { x: 20, y: 100, size: 14, font });
  // pdf-lib writes the font dictionary only when saving.
  const doc = await PDFDocument.load(await created.save());
  const dict = doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .find(
      (object): object is PDFDict =>
        object instanceof PDFDict && object.get(PDFName.of('Type')) === PDFName.of('Font'),
    );
  if (!dict) throw new Error('No font dict');
  const file = doc.context.register(
    doc.context.stream(new Uint8Array(fileBytes).fill(7), { Subtype: 'Type1C' }),
  );
  const descriptor = doc.context.register(
    doc.context.obj({ Type: 'FontDescriptor', FontName: fontName, Flags: 32, FontFile3: file }),
  );
  dict.set(PDFName.of('FontDescriptor'), descriptor);
  dict.set(PDFName.of('BaseFont'), PDFName.of(fontName));
  return doc.save();
}

describe('fonts', () => {
  it('lists embedded fonts with their sizes, subsets marked', async () => {
    const info = await inspectPdf({ name: 'a.pdf', bytes: await pdfWithEmbedded('ABCDEF+Inter') });
    expect(info.fonts).toEqual([{ name: 'Inter', subset: true, bytes: expect.any(Number) }]);
    expect(info.fonts[0]?.bytes).toBeGreaterThan(0);
  });

  it('drops a full copy of a standard font when making the file smaller', async () => {
    const source = { name: 'a.pdf', bytes: await pdfWithEmbedded('Helvetica') };
    const kept = await mergePdfs([source]);
    expect((await inspectPdf({ name: 'kept.pdf', bytes: kept.bytes })).fonts).toHaveLength(1);

    const { bytes } = await mergePdfs([source], { compress: { quality: 0.7, dpi: 150 } });
    const info = await inspectPdf({ name: 'out.pdf', bytes });
    expect(info.fonts).toEqual([]);
    expect(info.excerpt).toContain('Hello from Helvetica');
    expect(bytes.length).toBeLessThan(kept.bytes.length - 20_000);
  });

  it('keeps subsets and fonts that aren’t built in', async () => {
    for (const fontName of ['ABCDEF+Helvetica', 'Inter-Regular']) {
      const { bytes } = await mergePdfs(
        [{ name: 'a.pdf', bytes: await pdfWithEmbedded(fontName) }],
        {
          compress: { quality: 0.7, dpi: 150 },
        },
      );
      expect((await inspectPdf({ name: 'out.pdf', bytes })).fonts).toHaveLength(1);
    }
  });
});
