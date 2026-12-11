import {
  concatTransformationMatrix,
  drawObject,
  PDFAcroForm,
  PDFArray,
  PDFButton,
  PDFDict,
  PDFDropdown,
  PDFForm,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRef,
  PDFStream,
  PDFTextField,
  popGraphicsState,
  pushGraphicsState,
  type PDFDocument,
  type PDFField,
  type PDFObject,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { keepFieldsWithWidgets } from './forms';
import { name } from './objects';

/** Annotation flags (PDF 32000-1, 12.5.3) that keep an annotation off the screen. */
const HIDDEN = 1 << 1;
const NO_VIEW = 1 << 5;

const numbers = (value: PDFObject | undefined, length: number): number[] | undefined => {
  if (!(value instanceof PDFArray) || value.size() !== length) return undefined;
  const list = value.asArray().map((item) => (item instanceof PDFNumber ? item.asNumber() : NaN));
  return list.every(Number.isFinite) ? list : undefined;
};

/** Characters of WinAnsi (Helvetica's encoding) above ASCII and outside Latin-1. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/** True when Helvetica, as pdf-lib embeds it, can show every character of `text`. */
function fitsHelvetica(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const latin = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    if (!latin && !WIN_ANSI_EXTRA.has(char) && char !== '\n' && char !== '\r' && char !== '\t')
      return false;
  }
  return true;
}

/** The text pdf-lib would write into a field's appearance. */
function textShown(field: PDFField): string[] {
  if (field instanceof PDFTextField) return [field.getText() ?? ''];
  if (field instanceof PDFDropdown) return field.getSelected();
  if (field instanceof PDFOptionList) return field.getOptions();
  if (field instanceof PDFButton) {
    return field.acroField
      .getWidgets()
      .map((widget) => widget.getAppearanceCharacteristics()?.getCaptions()?.normal ?? '');
  }
  return [];
}

/**
 * Give every field widget that has no appearance one drawn by pdf-lib, so its value can be put
 * on the page. Returns the widgets that still have none. pdf-lib draws in Helvetica and turns
 * characters it can't show (Polish, Cyrillic…) into "?", so such fields stay fillable rather
 * than have their text mangled.
 */
function drawMissingAppearances(doc: PDFDocument): Set<string> {
  const failed = new Set<string>();
  const dict = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict);
  if (!dict) return failed;
  // Not doc.getForm(), which creates a form when there is none and strips XFA.
  const form = PDFForm.of(PDFAcroForm.fromDict(dict), doc);
  const drawn = (field: PDFField): boolean => {
    try {
      if (!field.needsAppearancesUpdate()) return true;
      if (!textShown(field).every(fitsHelvetica)) return false;
      field.defaultUpdateAppearances(form.getDefaultFont());
      return true;
    } catch {
      return false;
    }
  };
  for (const field of form.getFields()) {
    if (drawn(field)) continue;
    for (const widget of field.acroField.getWidgets()) {
      const ref = doc.context.getObjectRef(widget.dict);
      if (ref) failed.add(ref.toString());
    }
  }
  return failed;
}

interface Box {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/** The upright box around rectangle `[x1 y1 x2 y2]` after `matrix` moves it. */
function boundingBox(rect: readonly number[], matrix: readonly number[] = [1, 0, 0, 1, 0, 0]): Box {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = rect;
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = matrix;
  const corners: [number, number][] = [
    [x1, y1],
    [x2, y1],
    [x1, y2],
    [x2, y2],
  ];
  const xs = corners.map(([x, y]) => a * x + c * y + e);
  const ys = corners.map(([x, y]) => b * x + d * y + f);
  const left = Math.min(...xs);
  const bottom = Math.min(...ys);
  return { left, bottom, width: Math.max(...xs) - left, height: Math.max(...ys) - bottom };
}

/** The appearance an annotation shows when nobody points at it, or undefined. */
function normalAppearance(doc: PDFDocument, annotation: PDFDict): PDFStream | undefined {
  const normal = annotation.lookupMaybe(name('AP'), PDFDict)?.lookup(name('N'));
  if (normal instanceof PDFStream) return normal;
  if (!(normal instanceof PDFDict)) return undefined;
  // Check boxes and radio buttons keep one appearance per state; /AS picks the current one.
  const state = annotation.get(name('AS'));
  const chosen = state instanceof PDFName ? doc.context.lookup(normal.get(state)) : undefined;
  return chosen instanceof PDFStream ? chosen : undefined;
}

/**
 * Paint `appearance` into the annotation's rectangle the way a viewer does (PDF 32000-1,
 * 12.5.5): the form's bounding box, transformed by its matrix, is scaled and moved onto /Rect.
 * Returns false when the appearance or rectangle can't be used.
 */
function paint(page: PDFPage, annotation: PDFDict, appearance: PDFStream): boolean {
  const rect = numbers(annotation.lookup(name('Rect')), 4);
  const bbox = numbers(appearance.dict.lookup(name('BBox')), 4);
  if (!rect || !bbox) return false;
  const box = boundingBox(bbox, numbers(appearance.dict.lookup(name('Matrix')), 6));
  const target = boundingBox(rect);
  if (box.width <= 0 || box.height <= 0 || target.width <= 0 || target.height <= 0) return false;

  appearance.dict.set(name('Type'), name('XObject'));
  appearance.dict.set(name('Subtype'), name('Form'));
  const ref = page.doc.context.getObjectRef(appearance) ?? page.doc.context.register(appearance);
  const key = page.node.newXObject('Flat', ref);
  const scaleX = target.width / box.width;
  const scaleY = target.height / box.height;
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(
      scaleX,
      0,
      0,
      scaleY,
      target.left - box.left * scaleX,
      target.bottom - box.bottom * scaleY,
    ),
    drawObject(key),
    popGraphicsState(),
  );
  return true;
}

/**
 * Draw form fields and annotations (comments, highlights, stamps…) into the page content of
 * every page, then remove them, so they print the same everywhere and can't be changed. Links
 * stay. Hidden annotations and note pop-ups go without being drawn; a note that has no
 * appearance of its own stays, since viewers draw an icon for it that we can't reproduce.
 * Returns how many annotations were drawn.
 */
export function flattenAnnotations(doc: PDFDocument): number {
  const keepFillable = drawMissingAppearances(doc);
  const keptWidgets = new Set<string>();
  let drawn = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookup(name('Annots'));
    if (!(annots instanceof PDFArray)) continue;
    const kept: PDFObject[] = [];
    for (const item of annots.asArray()) {
      const annotation = doc.context.lookup(item);
      if (!(annotation instanceof PDFDict)) continue;
      const subtype = annotation.get(name('Subtype'));
      const key = item instanceof PDFRef ? item.toString() : '';
      if (subtype === name('Link') || keepFillable.has(key)) {
        kept.push(item);
        if (subtype === name('Widget')) keptWidgets.add(key);
        continue;
      }
      if (subtype === name('Popup')) continue;
      const flags = annotation.lookup(name('F'));
      const flagBits = flags instanceof PDFNumber ? flags.asNumber() : 0;
      if (flagBits & (HIDDEN | NO_VIEW)) continue;
      const appearance = normalAppearance(doc, annotation);
      if (appearance && paint(page, annotation, appearance)) drawn += 1;
      // A widget with nothing to draw (a box left unticked) shows nothing in any viewer.
      else if (subtype !== name('Widget')) kept.push(item);
    }
    if (kept.length > 0) page.node.set(name('Annots'), doc.context.obj(kept));
    else page.node.delete(name('Annots'));
  }
  if (keptWidgets.size > 0) keepFieldsWithWidgets(doc, keptWidgets);
  else doc.catalog.delete(name('AcroForm'));
  return drawn;
}
