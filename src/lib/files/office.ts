/** Office documents people often drop in by mistake, told apart by content. */
export type OfficeKind = 'word' | 'excel' | 'powerpoint' | 'opendocument' | 'office';

/** OLE compound file: Word, Excel and PowerPoint before 2007 (and a few other formats). */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];
/** Part names are stored twice, in each local header and in the directory at the end. */
const HEAD_BYTES = 64 * 1024;
const TAIL_BYTES = 256 * 1024;

/** The part each Office Open XML format can't do without. */
const OOXML_PARTS: readonly (readonly [string, OfficeKind])[] = [
  ['word/document.xml', 'word'],
  ['xl/workbook.xml', 'excel'],
  ['ppt/presentation.xml', 'powerpoint'],
];

const startsWith = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  signature.every((byte, i) => bytes[i] === byte);

/**
 * Tell Office files apart from the start and end of a file. A ZIP whose parts include
 * `word/document.xml` and the like is Office Open XML (.docx, .xlsx, .pptx); one that starts
 * with an uncompressed `mimetype` entry naming OpenDocument is ODF (.odt, .ods, .odp).
 */
export function detectOffice(head: Uint8Array, tail: Uint8Array): OfficeKind | null {
  if (startsWith(head, OLE_SIGNATURE)) return 'office';
  if (!startsWith(head, ZIP_SIGNATURE)) return null;
  // Names are ASCII here; latin1 keeps every byte as one character.
  const text = new TextDecoder('latin1').decode(head) + new TextDecoder('latin1').decode(tail);
  if (/^.{30}mimetypeapplication\/vnd\.oasis\.opendocument\./s.test(text)) return 'opendocument';
  for (const [part, kind] of OOXML_PARTS) if (text.includes(part)) return kind;
  return null;
}

/** Check a file's content (not its name) for an Office format. */
export async function officeKind(file: Blob): Promise<OfficeKind | null> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  const tail = new Uint8Array(
    await file.slice(Math.max(HEAD_BYTES, file.size - TAIL_BYTES)).arrayBuffer(),
  );
  return detectOffice(head, tail);
}
