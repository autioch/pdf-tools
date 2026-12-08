/** Browser file helpers: reading, type detection, naming and saving. */
export { hasPdfSignature, isPdfFile } from './detect';
export { readBytes } from './read';
export { saveBytes } from './save';
export { toFilename } from './filename';
export { createZip, type ZipEntry } from './zip';
