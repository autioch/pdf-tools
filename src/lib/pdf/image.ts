import { PDFDocument } from '@cantoo/pdf-lib';
import { PdfError } from './errors';
import { stripExtension } from '@shared';

/** How an image sits on its page. */
export type ImageFit = 'a4' | 'image';

/** One image, which becomes one page. */
export interface PageImage {
  readonly bytes: Uint8Array;
  readonly kind: 'jpeg' | 'png';
  /** Pixels per inch, when the file says (scans do); otherwise 96 is assumed. */
  readonly dpi?: number | undefined;
}

export interface ImageSource {
  readonly name: string;
  readonly images: readonly PageImage[];
  /** `a4`: on an A4 page with 10 mm margins, turned to landscape for wide images.
   *  `image`: a page the size of the image, at its resolution or 96 pixels per inch. */
  readonly fit: ImageFit;
}

const MM = 72 / 25.4;
const A4: readonly [number, number] = [210 * MM, 297 * MM];
const MARGIN = 10 * MM;
/** The resolution browsers and most image viewers assume. */
const SCREEN_DPI = 96;

/**
 * Put each JPEG or PNG on a page of its own, in order. Throws {@link PdfError} if an image
 * can't be read.
 */
export async function imageToPdf({ name, images, fit }: ImageSource): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const image of images) await addImagePage(doc, name, image, fit);
  doc.setTitle(stripExtension(name));
  doc.setProducer('pdf.jakub.page');
  doc.setCreator('pdf.jakub.page');
  return doc.save();
}

async function addImagePage(
  doc: PDFDocument,
  name: string,
  { bytes, kind, dpi }: PageImage,
  fit: ImageFit,
): Promise<void> {
  let image;
  try {
    image = kind === 'jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
  } catch (error) {
    throw new PdfError('invalid', `Couldn’t read the image “${name}”.`, name, { cause: error });
  }
  // A scan at 300 dpi is the size of the paper; a photo has no such size, so 96 dpi it is.
  const pointsPerPixel = 72 / (dpi && dpi > 0 ? dpi : SCREEN_DPI);
  const width = image.width * pointsPerPixel;
  const height = image.height * pointsPerPixel;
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
}
