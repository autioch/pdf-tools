import { PDFDocument } from '@cantoo/pdf-lib';
import { PdfError } from './errors';

/** How an image sits on its page. */
export type ImageFit = 'a4' | 'image';

export interface ImageSource {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly kind: 'jpeg' | 'png';
  /** `a4`: on an A4 page with 10 mm margins, turned to landscape for wide images.
   *  `image`: a page the size of the image, at 96 pixels per inch. */
  readonly fit: ImageFit;
}

const MM = 72 / 25.4;
const A4: readonly [number, number] = [210 * MM, 297 * MM];
const MARGIN = 10 * MM;
/** Points per pixel at the 96 dpi that browsers and most image viewers assume. */
const PX = 72 / 96;

/** Put one JPEG or PNG on a page of its own. Throws {@link PdfError} if the image can't be read. */
export async function imageToPdf({ name, bytes, kind, fit }: ImageSource): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  let image;
  try {
    image = kind === 'jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
  } catch (error) {
    throw new PdfError('invalid', `Couldn’t read the image “${name}”.`, name, { cause: error });
  }
  const width = image.width * PX;
  const height = image.height * PX;
  if (fit === 'image') {
    doc.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  } else {
    const [pageWidth, pageHeight] = width > height ? [A4[1], A4[0]] : A4;
    // Shrink to fit inside the margins; small images keep their size rather than blur.
    const scale = Math.min(1, (pageWidth - 2 * MARGIN) / width, (pageHeight - 2 * MARGIN) / height);
    const drawn = { width: width * scale, height: height * scale };
    doc.addPage([pageWidth, pageHeight]).drawImage(image, {
      x: (pageWidth - drawn.width) / 2,
      y: (pageHeight - drawn.height) / 2,
      ...drawn,
    });
  }
  doc.setTitle(name.replace(/\.[^.]+$/, ''));
  doc.setProducer('pdf.jakub.page');
  doc.setCreator('pdf.jakub.page');
  return doc.save();
}
