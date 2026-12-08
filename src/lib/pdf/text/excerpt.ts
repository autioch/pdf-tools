import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFRawStream,
  type PDFDocument,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { name } from '../objects';
import { createDecoder, type Decoder } from './font-decoder';
import { tokenize, type Token } from './tokenize';

const MAX_PAGES = 3;
/** Stop decoding huge content streams early; the excerpt only needs the start. */
const MAX_CONTENT_BYTES = 512 * 1024;
/** A TJ offset below this (in thousandths of an em) is wide enough to be a word gap. */
const WORD_GAP = -200;
const LINE_OPERATORS = new Set(['Td', 'TD', 'T*', 'Tm', "'", '"', 'ET']);

/**
 * Forms inside forms are rare; a crafted file could nest them without end, in a loop, or draw
 * one form thousands of times. Bound both how deep and how many forms are read per page.
 */
const MAX_FORM_DEPTH = 4;
const MAX_FORMS_PER_PAGE = 64;

/** The decoded bytes of `streams`, joined by newlines, stopping early on huge content. */
function joinStreams(streams: readonly unknown[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (const stream of streams) {
    if (!(stream instanceof PDFRawStream) || length > MAX_CONTENT_BYTES) continue;
    const bytes = decodePDFRawStream(stream).decode();
    chunks.push(bytes, Uint8Array.of(0x0a));
    length += bytes.length + 1;
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function pageContent(page: PDFPage): Uint8Array {
  const contents = page.node.Contents();
  return joinStreams(
    contents instanceof PDFArray
      ? contents.asArray().map((ref) => page.doc.context.lookup(ref))
      : [contents],
  );
}

/**
 * The text drawn by `content`, read with the fonts in `resources`. Form XObjects it draws
 * (`Do`) are read too, with their own resources: text laid over a scan by OCR lives in one.
 */
function contentText(
  doc: PDFDocument,
  content: Uint8Array,
  resources: PDFDict | undefined,
  limit: number,
  budget = { forms: MAX_FORMS_PER_PAGE },
  depth = 0,
): string {
  const fonts = resources?.lookupMaybe(name('Font'), PDFDict);
  const decoders = new Map<string, Decoder>();
  const decoderFor = (fontName: string): Decoder => {
    let decoder = decoders.get(fontName);
    if (!decoder) {
      decoder = createDecoder(fonts?.lookupMaybe(name(fontName), PDFDict));
      decoders.set(fontName, decoder);
    }
    return decoder;
  };
  const formText = (xobjectName: string): string => {
    if (depth >= MAX_FORM_DEPTH || budget.forms <= 0) return '';
    budget.forms -= 1;
    const xobjects = resources?.lookupMaybe(name('XObject'), PDFDict);
    const form = xobjects?.lookup(name(xobjectName));
    if (!(form instanceof PDFRawStream)) return '';
    if (form.dict.get(name('Subtype')) !== name('Form')) return '';
    const own = form.dict.lookupMaybe(name('Resources'), PDFDict) ?? resources;
    return contentText(doc, joinStreams([form]), own, limit, budget, depth + 1);
  };

  let decode: Decoder = decoderFor('');
  let text = '';
  const operands: Token[] = [];
  let array: Token[] | null = null;

  for (const token of tokenize(content)) {
    if (text.length > limit) break;
    if (token.type === 'arrayStart') {
      array = [];
    } else if (token.type === 'arrayEnd') {
      if (array) operands.push(...array);
      array = null;
    } else if (array) {
      array.push(token);
    } else if (token.type === 'operator') {
      const op = token.value;
      if (op === 'Tf') {
        const font = operands.find((t) => t.type === 'name');
        if (font?.type === 'name') decode = decoderFor(font.value);
      } else if (op === 'Tj' || op === "'" || op === '"' || op === 'TJ') {
        if (op !== 'Tj' && op !== 'TJ') text += '\n';
        for (const operand of operands) {
          if (operand.type === 'string') text += decode(operand.value);
          else if (op === 'TJ' && operand.type === 'number' && operand.value < WORD_GAP)
            text += ' ';
        }
      } else if (op === 'Do') {
        const xobject = operands.find((t) => t.type === 'name');
        if (xobject?.type === 'name') text += `\n${formText(xobject.value)}\n`;
      } else if (LINE_OPERATORS.has(op)) {
        text += '\n';
      }
      operands.length = 0;
    } else {
      operands.push(token);
    }
  }
  return text;
}

const pageText = (page: PDFPage, limit: number): string =>
  contentText(page.doc, pageContent(page), page.node.Resources(), limit);

/** Collapse whitespace and drop control characters. */
const normalize = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f�]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The first `maxChars` characters of text from the first pages, unformatted.
 * Returns null when no readable text is found (e.g. scanned documents).
 */
export function extractExcerpt(doc: PDFDocument, maxChars = 200): string | null {
  let text = '';
  for (const page of doc.getPages().slice(0, MAX_PAGES)) {
    try {
      text = normalize(`${text} ${pageText(page, maxChars * 2)}`);
    } catch {
      // Unreadable page content: try the next page.
    }
    if (text.length >= maxChars) break;
  }
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 3) return null;
  return text.length > maxChars ? `${text.slice(0, maxChars).replace(/\s+\S*$/, '')}…` : text;
}
