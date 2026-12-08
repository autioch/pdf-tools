import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { imageToPdf, PdfError } from './index';
import { makeJpegHeader, makePng } from './test-utils';

const pageSize = async (bytes: Uint8Array) => {
  const page = (await PDFDocument.load(bytes)).getPages();
  expect(page).toHaveLength(1);
  const [first] = page;
  return first ? [Math.round(first.getWidth()), Math.round(first.getHeight())] : [];
};

describe('imageToPdf', () => {
  it('puts an image on an A4 page, landscape when it’s wide', async () => {
    const tall = await imageToPdf({
      name: 'a.png',
      bytes: makePng(30, 40),
      kind: 'png',
      fit: 'a4',
    });
    expect(await pageSize(tall)).toEqual([595, 842]);
    const wide = await imageToPdf({
      name: 'b.png',
      bytes: makePng(40, 30),
      kind: 'png',
      fit: 'a4',
    });
    expect(await pageSize(wide)).toEqual([842, 595]);
  });

  it('makes the page the size of the image at 96 dpi when asked', async () => {
    const pdf = await imageToPdf({
      name: 'scan.jpg',
      bytes: makeJpegHeader(800, 1200),
      kind: 'jpeg',
      fit: 'image',
    });
    expect(await pageSize(pdf)).toEqual([600, 900]);
    expect((await PDFDocument.load(pdf)).getTitle()).toBe('scan');
  });

  it('rejects bytes that aren’t the image they claim to be', async () => {
    await expect(
      imageToPdf({ name: 'x.png', bytes: new Uint8Array([1, 2, 3]), kind: 'png', fit: 'a4' }),
    ).rejects.toBeInstanceOf(PdfError);
  });
});
