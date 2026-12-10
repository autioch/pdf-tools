import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { imageToPdf, PdfError } from './index';
import { makeJpegHeader, makePng } from './test-utils';

const pageSizes = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes))
    .getPages()
    .map((page) => [Math.round(page.getWidth()), Math.round(page.getHeight())]);

describe('imageToPdf', () => {
  it('puts an image on an A4 page, landscape when it’s wide', async () => {
    const tall = await imageToPdf({
      name: 'a.png',
      images: [{ bytes: makePng(30, 40), kind: 'png' }],
      fit: 'a4',
    });
    expect(await pageSizes(tall)).toEqual([[595, 842]]);
    const wide = await imageToPdf({
      name: 'b.png',
      images: [{ bytes: makePng(40, 30), kind: 'png' }],
      fit: 'a4',
    });
    expect(await pageSizes(wide)).toEqual([[842, 595]]);
  });

  it('makes the page the size of the image at 96 dpi when asked', async () => {
    const pdf = await imageToPdf({
      name: 'scan.jpg',
      images: [{ bytes: makeJpegHeader(800, 1200), kind: 'jpeg' }],
      fit: 'image',
    });
    expect(await pageSizes(pdf)).toEqual([[600, 900]]);
    expect((await PDFDocument.load(pdf)).getTitle()).toBe('scan');
  });

  it('puts each image on its own page, sized by its resolution when it has one', async () => {
    const pdf = await imageToPdf({
      name: 'fax.tif',
      images: [
        { bytes: makePng(600, 300), kind: 'png', dpi: 200 },
        { bytes: makePng(96, 192), kind: 'png' },
      ],
      fit: 'image',
    });
    expect(await pageSizes(pdf)).toEqual([
      [216, 108],
      [72, 144],
    ]);
  });

  it('rejects bytes that aren’t the image they claim to be', async () => {
    await expect(
      imageToPdf({
        name: 'x.png',
        images: [{ bytes: new Uint8Array([1, 2, 3]), kind: 'png' }],
        fit: 'a4',
      }),
    ).rejects.toBeInstanceOf(PdfError);
  });
});
