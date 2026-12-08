/// <reference lib="webworker" />
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { documentOptions } from './options';
import { NoFilterFactory, OffscreenCanvasFactory } from './worker-factories';
import type {
  RenderOperationName,
  RenderOperations,
  RenderRequest,
  RenderResponse,
} from './protocol';

declare const self: DedicatedWorkerGlobalScope;

// pdf.js starts its own worker from here, or falls back to running it in this thread, which is
// fine: we are already off the main thread. Importing pdf.worker directly would take over
// `onmessage`.
GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** About an A3 page at 300 dpi; well inside every browser's canvas limit. */
const MAX_PIXELS = 20_000_000;

const documents = new Map<string, PDFDocumentLoadingTask>();

const openDocument = (id: string): Promise<PDFDocumentProxy> => {
  const task = documents.get(id);
  if (!task) throw new Error(`No open document “${id}”.`);
  return task.promise;
};

const handlers: {
  [K in RenderOperationName]: (
    input: RenderOperations[K]['input'],
  ) => Promise<RenderOperations[K]['output']>;
} = {
  async open({ id, bytes, password }) {
    const task = getDocument({
      ...documentOptions(bytes, self.location.origin, password),
      CanvasFactory: OffscreenCanvasFactory,
      FilterFactory: NoFilterFactory,
    });
    documents.set(id, task);
    try {
      return { pageCount: (await task.promise).numPages };
    } catch (error) {
      documents.delete(id);
      await task.destroy();
      throw error;
    }
  },
  async render({ id, page: pageNumber, width, scale }) {
    const page = await (await openDocument(id)).getPage(pageNumber);
    try {
      const unscaled = page.getViewport({ scale: 1 });
      const wanted = width ? width / unscaled.width : (scale ?? 1);
      // A poster or plan at 300 dpi would need a canvas larger than browsers allow.
      const fits = Math.sqrt(MAX_PIXELS / (unscaled.width * unscaled.height));
      const viewport = page.getViewport({ scale: Math.min(wanted, fits) });
      const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      // pdf.js types only mention <canvas>, but it draws on an OffscreenCanvas just the same.
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      return canvas.transferToImageBitmap();
    } finally {
      page.cleanup();
    }
  },
  async release({ id }) {
    const task = documents.get(id);
    documents.delete(id);
    await task?.destroy();
    return undefined;
  },
};

self.addEventListener('message', async (event: MessageEvent<RenderRequest>) => {
  const { id, op, input } = event.data;
  let response: RenderResponse;
  let transfer: Transferable[] = [];
  try {
    const handler = handlers[op] as (input: unknown) => Promise<unknown>;
    const output = await handler(input);
    if (output instanceof ImageBitmap) transfer = [output];
    response = { id, ok: true, output };
  } catch (error) {
    response = { id, ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response, transfer);
});
