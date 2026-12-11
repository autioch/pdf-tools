import {
  degrees,
  PageSizes,
  PDFObjectCopier,
  PDFPage,
  PDFPageLeaf,
  type PDFDocument,
} from '@cantoo/pdf-lib';
import { compressImages, type ImageCompression, type ImageEncoder } from './compress-images';
import { dedupeStreams } from './dedupe';
import { dropStandardFonts } from './fonts';
import { PdfError } from './errors';
import { flattenAnnotations } from './flatten';
import { writeXmp } from './xmp';
import { addPageNumbers, type PageNumberPosition } from './page-numbers';
import { addWatermark, type TextDrawer, type Watermark } from './watermark';
import { fitPages, type PageSize } from './page-size';
import { applyMargins, type Margins } from './margins';
import { shownPage } from './page-space';
import { pruneUnreachable } from './objects';
import { ALL_ALLOWED, toEncryptPermissions, type PdfPermissions } from './permissions';
import { sanitizePages, type SanitizeReport } from './sanitize';
import { pruneTagLinks, type CopyObject } from './tags';

export type Rotation = 0 | 90 | 180 | 270;

/** In a page list, adds a blank page instead of copying one. */
const BLANK_PAGE = -1;

/** Pages copied into an output, and the copier that copied them. */
export interface AppendedPages {
  /** The new pages, in order. */
  readonly pages: PDFPage[];
  /** Copies another object of the source the same way, sharing what the pages brought. */
  readonly copy: CopyObject;
}

/**
 * Copy `indices` of `doc` to the end of `output`, adding the extra turn asked for each page.
 * {@link BLANK_PAGE} adds a blank page the size of the page before it as shown, or of the
 * document's first page when it leads.
 */
export async function appendPages(
  output: PDFDocument,
  doc: PDFDocument,
  indices: readonly number[],
  rotations: Readonly<Record<number, Rotation>> = {},
): Promise<AppendedPages> {
  await doc.flush();
  const copier = PDFObjectCopier.for(doc.context, output.context);
  const sourcePages = doc.getPages();
  const copied = new Set<number>();
  const pages: PDFPage[] = [];
  const first = sourcePages[0] ? shownPage(sourcePages[0]) : undefined;
  let size: [number, number] = first ? [first.width, first.height] : [...PageSizes.A4];
  for (const index of indices) {
    const source = index === BLANK_PAGE ? undefined : sourcePages[index];
    if (!source) {
      pages.push(output.addPage(size));
      continue;
    }
    // The first copy is reached through the page's own reference, so the tag tree, copied
    // later with the same copier, points at it. Repeats are separate copies.
    const ref = copied.has(index)
      ? output.context.register(copier.copy(source.node))
      : copier.copy(source.ref);
    copied.add(index);
    const node = output.context.lookup(ref);
    if (!(node instanceof PDFPageLeaf)) throw new Error('A copied page is not a page.');
    const copy = PDFPage.of(node, ref, output);
    const turn = rotations[index] ?? 0;
    if (turn) copy.setRotation(degrees((copy.getRotation().angle + turn) % 360));
    output.addPage(copy);
    const shown = shownPage(copy);
    size = [shown.width, shown.height];
    pages.push(copy);
  }
  return { pages, copy: copier.copy };
}

export interface FinishOptions {
  /** Title stored in the document's metadata. */
  readonly title?: string | undefined;
  /** Author stored in the document's metadata; none when empty. */
  readonly author?: string | undefined;
  /** Fit every page to this paper size. */
  readonly pageSize?: PageSize | undefined;
  /** Add a white margin to every page, or trim its edges. */
  readonly margins?: Margins | undefined;
  /** Number the pages from 1 at this spot. */
  readonly pageNumbers?: PageNumberPosition | undefined;
  /** Lay this text over every page; needs `drawText`. */
  readonly watermark?: Watermark | undefined;
  /** Supplied by the worker, which has a canvas; without it no watermark is drawn. */
  readonly drawText?: TextDrawer | undefined;
  /** Draw form fields and annotations (except links) into the pages and remove them. */
  readonly flatten?: boolean | undefined;
  /** Make the file smaller: drop built-in fonts, and re-encode large images with `encodeImage`. */
  readonly compress?: ImageCompression | undefined;
  /** Supplied by the worker, which has a canvas; without it images are left as they are. */
  readonly encodeImage?: ImageEncoder | undefined;
  /** Encrypt the file (AES-256) so it opens only with this password. */
  readonly password?: string | undefined;
  /** Limits to carry over from the sources; the file then opens without a password, limited. */
  readonly restrictions?: PdfPermissions | null | undefined;
}

/**
 * An owner password nobody sees. Viewers that honor permissions let the owner password lift
 * them, so it must be unguessable; nobody needs it, since a password only guards opening.
 */
function randomOwnerPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Strip active content, flatten forms if asked, share repeated streams, shrink images if asked, stamp our metadata,
 * encrypt if a password is given, and save.
 */
export async function finishDocument(
  output: PDFDocument,
  {
    title,
    author,
    pageSize,
    margins,
    pageNumbers,
    watermark,
    drawText,
    flatten,
    compress,
    encodeImage,
    password,
    restrictions,
  }: FinishOptions = {},
): Promise<{ bytes: Uint8Array; report: SanitizeReport }> {
  const report = sanitizePages(output);
  // After sanitizing, so removed attachments aren't drawn; before fitting, so what's drawn
  // scales with the page.
  if (flatten) flattenAnnotations(output);
  // After both, which remove annotations the tag tree may still point at.
  pruneTagLinks(output);
  // Trimmed edges first, so fitting scales what's left up to the paper; a margin last, so
  // it's the same width on any paper. All before the numbers, which sit on the paper.
  if (margins?.mode === 'trim') applyMargins(output, margins);
  if (pageSize) fitPages(output, pageSize);
  if (margins?.mode === 'add') applyMargins(output, margins);
  // Under the numbers, so they stay readable on a strong watermark.
  if (watermark && drawText) await addWatermark(output, watermark, drawText);
  if (pageNumbers) addPageNumbers(output, pageNumbers);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (title) output.setTitle(title);
  if (author) output.setAuthor(author);
  writeXmp(output);
  dedupeStreams(output.context);
  if (compress) {
    // A full copy of a font every viewer has built in is pure weight.
    dropStandardFonts(output);
    if (encodeImage) await compressImages(output, compress, encodeImage);
  }
  pruneUnreachable(output.context);
  if (password || restrictions) {
    output.encrypt({
      // Empty with only restrictions: every viewer opens it without asking.
      userPassword: password ?? '',
      ownerPassword: randomOwnerPassword(),
      permissions: toEncryptPermissions(restrictions ?? ALL_ALLOWED),
    });
  }
  // Fields keep the appearances they came with; drawing a form's fields (flatten) also makes
  // pdf-lib cache a form that save() would redraw, after the fields are gone.
  return { bytes: await output.save({ updateFieldAppearances: false }), report };
}

/** Throws unless `pages` is a non-empty list of valid zero-based indices. */
export function checkPages(pages: readonly number[], pageCount: number, name: string): void {
  const valid = pages.every(
    (index) => index === BLANK_PAGE || (Number.isInteger(index) && index >= 0 && index < pageCount),
  );
  if (pages.length === 0 || !valid) {
    throw new PdfError('invalid-pages', `Some of the chosen pages aren’t in “${name}”.`, name);
  }
}
