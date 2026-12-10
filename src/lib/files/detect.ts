const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
/** The spec allows leading garbage before the header; readers accept it within the first 1 KB. */
const HEADER_SEARCH_LIMIT = 1024;

/** True if `bytes` contains the PDF header signature near the start. */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - PDF_SIGNATURE.length, HEADER_SEARCH_LIMIT);
  for (let offset = 0; offset <= limit; offset++) {
    if (PDF_SIGNATURE.every((byte, i) => bytes[offset + i] === byte)) return true;
  }
  return false;
}

/** Check a file's content (not its name or MIME type) for the PDF signature. */
export async function isPdfFile(file: Blob): Promise<boolean> {
  const head = file.slice(0, HEADER_SEARCH_LIMIT + PDF_SIGNATURE.length);
  return hasPdfSignature(new Uint8Array(await head.arrayBuffer()));
}

/** What a file holds, judged by its first bytes. */
export type FileKind =
  'pdf' | 'jpeg' | 'png' | 'webp' | 'heic' | 'avif' | 'gif' | 'bmp' | 'tiff' | 'unknown';

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0): boolean =>
  signature.every((byte, i) => bytes[at + i] === byte);
const ascii = (text: string): number[] => [...text].map((char) => char.charCodeAt(0));

/** HEIF brands used by phone cameras (HEIC) and generic HEIF images. */
const HEIF_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'];
/** AVIF stills and sequences. */
const AVIF_BRANDS = ['avif', 'avis'];
/** Sizes of the BMP info headers in use; "BM" alone also starts plenty of text. */
const BMP_HEADER_SIZES = [12, 40, 52, 56, 108, 124];

/** The major brand, then the compatible ones, of an ISO media file's `ftyp` box. */
function ftypBrands(bytes: Uint8Array): string[] {
  const size = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
  const end = Math.min(size, bytes.length);
  const brands = [String.fromCharCode(...bytes.subarray(8, 12))];
  // Bytes 12–15 hold the minor version.
  for (let at = 16; at + 4 <= end; at += 4) {
    brands.push(String.fromCharCode(...bytes.subarray(at, at + 4)));
  }
  return brands;
}

/** Tell PDFs and the image formats we accept apart by their signatures. */
export function detectKind(bytes: Uint8Array): FileKind {
  if (hasPdfSignature(bytes)) return 'pdf';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'webp';
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'gif';
  if (startsWith(bytes, ascii('II*\0')) || startsWith(bytes, ascii('MM\0*'))) return 'tiff';
  if (startsWith(bytes, ascii('BM')) && bytes.length >= 18) {
    const header = new DataView(bytes.buffer, bytes.byteOffset + 14, 4).getUint32(0, true);
    if (BMP_HEADER_SIZES.includes(header)) return 'bmp';
  }
  if (startsWith(bytes, ascii('ftyp'), 4)) {
    const brands = ftypBrands(bytes);
    // Both formats share the generic mif1/msf1 brands; an AVIF brand anywhere settles it.
    if (brands.some((brand) => AVIF_BRANDS.includes(brand))) return 'avif';
    if (HEIF_BRANDS.includes(brands[0] ?? '')) return 'heic';
  }
  return 'unknown';
}

/** Check a file's content (not its name or MIME type) for what it holds. */
export async function fileKind(file: Blob): Promise<FileKind> {
  const head = file.slice(0, HEADER_SEARCH_LIMIT + PDF_SIGNATURE.length);
  return detectKind(new Uint8Array(await head.arrayBuffer()));
}
