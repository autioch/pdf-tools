import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { PdfError } from './errors';
import { loadDocument } from './load';
import type { PdfSource } from './types';

/** Recognized text for one page: a one-page PDF of invisible text, as OCR engines write it. */
export interface TextLayer {
  /** 0-based page index in the source. */
  readonly page: number;
  /** Its page has the size of the page as shown (rotation applied); only the scale may differ. */
  readonly pdf: Uint8Array;
}

export interface TextLayerInput {
  readonly source: PdfSource;
  readonly layers: readonly TextLayer[];
}

/**
 * Lay each text layer over its page, so the page's text can be searched and selected while it
 * looks the same (the approach of ocrmypdf). Returns the whole document, saved without a
 * password.
 */
export async function addTextLayers({ source, layers }: TextLayerInput): Promise<Uint8Array> {
  const { doc } = await loadDocument(source.bytes, source.name, source.password);
  for (const layer of layers) {
    if (layer.page < 0 || layer.page >= doc.getPageCount()) {
      throw new PdfError('invalid-pages', `Page ${layer.page + 1} isn't in the file.`, source.name);
    }
    const page = doc.getPage(layer.page);
    const [text] = await doc.embedPdf(await PDFDocument.load(layer.pdf), [0]);
    if (!text) continue;
    const box = page.getCropBox();
    const turn = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
    const sideways = turn === 90 || turn === 270;
    // The layer is drawn as the page is shown; turn it back into the page's own coordinates.
    // A /Rotate of 90 turns the page clockwise, so the layer turns counterclockwise from the
    // corner that ends up at the bottom left of the shown page.
    const corner = {
      0: [box.x, box.y],
      90: [box.x + box.width, box.y],
      180: [box.x + box.width, box.y + box.height],
      270: [box.x, box.y + box.height],
    }[turn];
    page.drawPage(text, {
      x: corner[0] ?? 0,
      y: corner[1] ?? 0,
      width: sideways ? box.height : box.width,
      height: sideways ? box.width : box.height,
      rotate: degrees(turn),
    });
  }
  return doc.save();
}
