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
