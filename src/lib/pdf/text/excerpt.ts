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

function pageContent(page: PDFPage): Uint8Array {
  const contents = page.node.Contents();
  const streams =
    contents instanceof PDFArray
      ? contents.asArray().map((ref) => page.doc.context.lookup(ref))
      : [contents];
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

function pageText(page: PDFPage, limit: number): string {
  const fonts = page.node.Resources()?.lookupMaybe(name('Font'), PDFDict);
  const decoders = new Map<string, Decoder>();
  const decoderFor = (fontName: string): Decoder => {
    let decoder = decoders.get(fontName);
    if (!decoder) {
      decoder = createDecoder(fonts?.lookupMaybe(name(fontName), PDFDict));
      decoders.set(fontName, decoder);
    }
    return decoder;
  };

  let decode: Decoder = decoderFor('');
  let text = '';
  const operands: Token[] = [];
  let array: Token[] | null = null;

  for (const token of tokenize(pageContent(page))) {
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
