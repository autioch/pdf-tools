/** Browser file helpers: reading, type detection, naming, images and saving. */
export { detectKind, fileKind, hasPdfSignature, isPdfFile, type FileKind } from './detect';
export { ImageDecodeError, jpegOrientation, prepareImage, type EmbeddableImage } from './image';
export { detectOffice, officeKind, type OfficeKind } from './office';
export { readBytes } from './read';
export { saveBytes } from './save';
export { toFilename } from './filename';
export { createZip, type ZipEntry } from './zip';
