/** Runs `@lib/pdf` operations in a Web Worker so large files don't freeze the UI. */
export { createPdfWorker, PdfWorkerError, type PdfWorkerClient, type RunOptions } from './client';
export type { Operations, OperationName } from './protocol';
