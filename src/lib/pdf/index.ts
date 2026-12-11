/**
 * Pure PDF operations. No DOM access — safe to run in a Web Worker or Node.
 * The only module allowed to import `pdf-lib`.
 */
export {
  mergePdfs,
  startMerge,
  type MergeOptions,
  type MergeSession,
  type MergeProgress,
  type MergeResult,
  type Rotation,
  type MergeSource,
} from './merge';
export {
  type ImageCompression,
  type ImageEncodeRequest,
  type ImageEncoder,
} from './compress-images';
export { imageToPdf, type ImageFit, type ImageSource, type PageImage } from './image';
export { splitPdf, type SplitInput, type SplitResult } from './split';
export { addTextLayers, type TextLayerInput } from './text-layer';
export type { SanitizeReport } from './sanitize';
export { inspectPdf } from './inspect';
export { reportPdf, type PdfReport } from './report';
export type { PdfFont } from './fonts';
export type { PdfPermissions } from './permissions';
export type { PageNumberPosition } from './page-numbers';
export type { Stamp } from './stamp';
export type { TextDrawer, Watermark, WatermarkPosition, WatermarkStrength } from './watermark';
export type { PageSize } from './page-size';
export type { Margins } from './margins';
export { isOutOfMemory, PdfError, type PdfErrorCode } from './errors';
export type { PdfSource, PdfInfo, PdfPageSize, PdfSizeBreakdown } from './types';
