import type { PDFDict } from '@cantoo/pdf-lib';
import { decodePDFRawStream, PDFRawStream } from '@cantoo/pdf-lib';
import { name } from '../objects';
import { parseToUnicode } from './cmap';

export type Decoder = (bytes: Uint8Array) => string;

/** WinAnsiEncoding differs from Latin-1 only in 0x80–0x9F. */
const WIN_ANSI_EXTRA: Record<number, string> = {
  0x80: '€',
  0x82: '‚',
  0x83: 'ƒ',
  0x84: '„',
  0x85: '…',
  0x86: '†',
  0x87: '‡',
  0x88: 'ˆ',
  0x89: '‰',
  0x8a: 'Š',
  0x8b: '‹',
  0x8c: 'Œ',
  0x8e: 'Ž',
  0x91: '‘',
  0x92: '’',
  0x93: '“',
  0x94: '”',
  0x95: '•',
  0x96: '–',
  0x97: '—',
  0x98: '˜',
  0x99: '™',
  0x9a: 'š',
  0x9b: '›',
  0x9c: 'œ',
  0x9e: 'ž',
  0x9f: 'Ÿ',
};

const singleByte: Decoder = (bytes) =>
  Array.from(bytes, (b) => WIN_ANSI_EXTRA[b] ?? (b >= 0x20 ? String.fromCharCode(b) : ' ')).join(
    '',
  );

const unreadable: Decoder = () => '';

function toUnicodeDecoder(stream: PDFRawStream): Decoder {
  const source = new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode());
  const { codeLength, map } = parseToUnicode(source);
  return (bytes) => {
    let out = '';
    for (let i = 0; i + codeLength <= bytes.length; i += codeLength) {
      let code = 0;
      for (let k = 0; k < codeLength; k++) code = code * 256 + (bytes[i + k] ?? 0);
      out += map.get(code) ?? '';
    }
    return out;
  };
}

/**
 * Best-effort mapping from a font's character codes to text: the ToUnicode CMap when present,
 * otherwise single-byte WinAnsi for simple fonts. Composite fonts without a CMap can't be read.
 */
export function createDecoder(font: PDFDict | undefined): Decoder {
  if (!font) return singleByte;
  const toUnicode = font.lookup(name('ToUnicode'));
  if (toUnicode instanceof PDFRawStream) {
    try {
      return toUnicodeDecoder(toUnicode);
    } catch {
      // A broken CMap: fall through to the font type.
    }
  }
  return font.get(name('Subtype')) === name('Type0') ? unreadable : singleByte;
}
