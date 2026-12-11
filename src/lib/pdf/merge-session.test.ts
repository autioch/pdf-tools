import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, startMerge } from './index';
import { makePdf, pageWidths } from './test-utils';

const MB = 1024 * 1024;

/** A one-page PDF carrying an uncompressed `size`-byte image, so its weight is all in buffers. */
async function heavyPdf(size: number, fill: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const image = doc.context.register(
    doc.context.stream(new Uint8Array(size).fill(fill), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: size / 3 / 1024,
      Height: 1024,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
    }),
  );
  doc.addPage([200 + fill, 200]).node.setXObject(PDFName.of('Im0'), image);
  return doc.save({ useObjectStreams: false });
}

const gc = (globalThis as { gc?: () => void }).gc;

const heldBuffers = () => {
  gc?.();
  return process.memoryUsage().arrayBuffers;
};

describe('merge session', () => {
  it('gives the same pages as merging the list at once', async () => {
    const files = [await makePdf(2), await makePdf(3)];
    const session = await startMerge({ title: 'Both' });
    await session.add({ name: 'a.pdf', bytes: files[0] ?? new Uint8Array() });
    await session.add({ name: 'b.pdf', bytes: files[1] ?? new Uint8Array(), pages: [2, 0] });
    const { bytes } = await session.finish();
    const all = await mergePdfs(
      [
        { name: 'a.pdf', bytes: await makePdf(2) },
        { name: 'b.pdf', bytes: await makePdf(3), pages: [2, 0] },
      ],
      { title: 'Both' },
    );
    expect(await pageWidths(bytes)).toEqual(await pageWidths(all.bytes));
    expect(await pageWidths(bytes)).toEqual([100, 101, 102, 100]);
  });

  it('refuses to save nothing, or to go on after saving', async () => {
    const empty = await startMerge();
    await expect(empty.finish()).rejects.toMatchObject({ code: 'empty-input' });
    await expect(empty.add({ name: 'a.pdf', bytes: await makePdf(1) })).rejects.toThrow(
      /already been saved/,
    );
  });

  it('holds only one source at a time', async () => {
    expect(gc, 'run with --expose-gc (vitest.config.ts)').toBeTypeOf('function');
    const size = 15 * MB;
    const count = 6;
    const before = heldBuffers();
    const session = await startMerge();
    let peak = 0;
    for (let index = 0; index < count; index++) {
      // Read and dropped one at a time, as the page sends them to the worker.
      await session.add({ name: `${index}.pdf`, bytes: await heavyPdf(size, index) });
      peak = Math.max(peak, heldBuffers() - before);
    }
    // The output keeps a copy of every image (count × size). Holding the sources as well would
    // double that.
    expect(peak).toBeLessThan(count * size + 2 * size);
    const { bytes } = await session.finish();
    expect(await pageWidths(bytes)).toEqual([200, 201, 202, 203, 204, 205]);
  });
});
