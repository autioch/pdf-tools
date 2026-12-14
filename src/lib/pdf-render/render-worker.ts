/// <reference lib="webworker" />
import {
  getDocument,
  PDFWorker,
  Util,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { changedPixels, comparableText, markChanges } from './differences';
import { looksBlank } from './ink';
import { layoutText, type TextRun } from './text-layout';
import { documentOptions } from './options';
import { NoFilterFactory, OffscreenCanvasFactory } from './worker-factories';
import type { LabeledPage, PageRef } from './protocol';
import type {
  RenderOperationName,
  RenderOperations,
  RenderRequest,
  RenderResponse,
} from './protocol';

declare const self: DedicatedWorkerGlobalScope;

// pdf.js can't start its own worker from inside a worker (it reads `window.location`) and would
// fall back to this thread with a console warning, so it gets one started here. Passed to each
// document, it outlives them: a worker pdf.js makes from a shared port dies with the first
// document closed. Importing pdf.worker into this thread instead would take over `onmessage`.
const pdfWorker = PDFWorker.create({ port: new Worker(pdfWorkerUrl, { type: 'module' }) });

/** Device pixels: enough to see a word, few enough to check 200 pages in a few seconds. */
const BLANK_CHECK_WIDTH = 150;

/** About an A3 page at 300 dpi; well inside every browser's canvas limit. */
const MAX_PIXELS = 20_000_000;

/** JPEG quality for saved pages: text stays crisp, files stay a fraction of PNG's size. */
const JPEG_QUALITY = 0.9;

/** The largest scale at which a page still fits the canvas limit. */
const fittingScale = (width: number, height: number, wanted: number) =>
  Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height)));

const documents = new Map<string, PDFDocumentLoadingTask>();

const openDocument = (id: string): Promise<PDFDocumentProxy> => {
  const task = documents.get(id);
  if (!task) throw new Error(`No open document “${id}”.`);
  return task.promise;
};

/**
 * Draw a page on white at `scale` (as large as the canvas limit allows), turned `rotation`
 * degrees on top of its own rotation.
 */
async function drawOnWhite({ id, page: pageNumber }: PageRef, scale: number, rotation = 0) {
  const page = await (await openDocument(id)).getPage(pageNumber);
  try {
    const unscaled = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: fittingScale(unscaled.width, unscaled.height, scale),
      rotation: (page.rotate + rotation) % 360,
    });
    const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
      background: '#ffffff',
    }).promise;
    return canvas;
  } finally {
    page.cleanup();
  }
}

/** A page drawn on white, with its pixels. */
async function drawPage(page: PageRef, scale: number) {
  const canvas = await drawOnWhite(page, scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas.');
  return { canvas, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Space around and between the pages of a comparison, and the label's height, in points. */
const GAP = 16;
const LABEL = 22;
/** Gray behind the pages, so white paper stands out; labels in near-black. */
const BACKDROP = '#e5e5e5';
const INK = '#171717';

/** Two pages side by side under their labels, with what changed on `b` marked red. */
async function drawComparison(a: LabeledPage, b: LabeledPage, scale: number) {
  const [left, right] = await Promise.all([
    a.page && drawPage(a.page, scale),
    b.page && drawPage(b.page, scale),
  ]);
  if (left && right && left.canvas.width === right.canvas.width) {
    if (left.canvas.height === right.canvas.height) {
      const changed = changedPixels(left.pixels.data, right.pixels.data);
      markChanges(right.pixels.data, right.canvas.width, right.canvas.height, changed);
    }
  }
  const gap = Math.round(GAP * scale);
  const label = Math.round(LABEL * scale);
  // An empty side takes the other page's size, so the layout stays the same.
  const leftSize = left ?? right;
  const rightSize = right ?? left;
  const width = (leftSize?.canvas.width ?? 0) + (rightSize?.canvas.width ?? 0) + 3 * gap;
  const height = Math.max(leftSize?.canvas.height ?? 0, rightSize?.canvas.height ?? 0);
  const canvas = new OffscreenCanvas(width, height + label + 2 * gap);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas.');
  context.fillStyle = BACKDROP;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = INK;
  context.font = `${Math.round(12 * scale)}px sans-serif`;
  context.textBaseline = 'top';
  const sides = [
    { side: a, drawn: left, x: gap, width: leftSize?.canvas.width ?? 0 },
    {
      side: b,
      drawn: right,
      x: 2 * gap + (leftSize?.canvas.width ?? 0),
      width: rightSize?.canvas.width ?? 0,
    },
  ];
  for (const { side, drawn, x, width: room } of sides) {
    context.fillText(side.label, x, gap, room);
    if (drawn) context.putImageData(drawn.pixels, x, gap + label);
  }
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
  return new Uint8Array(await blob.arrayBuffer());
}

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
      worker: pdfWorker,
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
      const viewport = page.getViewport({
        scale: fittingScale(unscaled.width, unscaled.height, wanted),
      });
      const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      // pdf.js types only mention <canvas>, but it draws on an OffscreenCanvas just the same.
      await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
      return canvas.transferToImageBitmap();
    } finally {
      page.cleanup();
    }
  },
  async image({ id, page, scale, rotation, type }) {
    const canvas = await drawOnWhite({ id, page }, scale, rotation);
    const blob = await canvas.convertToBlob({ type, quality: JPEG_QUALITY });
    return new Uint8Array(await blob.arrayBuffer());
  },
  async layout({ id, page: pageNumber, rotation }) {
    const page = await (await openDocument(id)).getPage(pageNumber);
    try {
      const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
      const { items } = await page.getTextContent();
      const runs = items.flatMap((item): TextRun[] => {
        if (!('str' in item) || item.str === '') return [];
        // Where the run sits on the page as shown, top-left origin, and its font's height.
        const [, , c = 0, d = 0, x = 0, y = 0] = Util.transform(
          viewport.transform,
          item.transform,
        ) as number[];
        return [{ text: item.str, x, y, width: item.width, size: Math.hypot(c, d) }];
      });
      return layoutText(runs);
    } finally {
      page.cleanup();
    }
  },
  async text({ id, page: pageNumber }) {
    const page = await (await openDocument(id)).getPage(pageNumber);
    try {
      const { items } = await page.getTextContent();
      return comparableText(items.map((item) => ('str' in item ? item.str : '')).join(''));
    } finally {
      page.cleanup();
    }
  },
  async difference({ a, b, scale }) {
    const left = await drawPage(a, scale);
    const right = await drawPage(b, scale);
    const sameSize =
      left.canvas.width === right.canvas.width && left.canvas.height === right.canvas.height;
    return sameSize ? changedPixels(left.pixels.data, right.pixels.data).length : null;
  },
  comparison: ({ a, b, scale }) => drawComparison(a, b, scale),
  async blankPages({ id }) {
    const doc = await openDocument(id);
    const blank: number[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      try {
        const viewport = page.getViewport({
          scale: BLANK_CHECK_WIDTH / page.getViewport({ scale: 1 }).width,
        });
        const canvas = new OffscreenCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
        const context = canvas.getContext('2d');
        if (!context) continue;
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        if (looksBlank(data, canvas.width, canvas.height)) blank.push(number);
      } finally {
        page.cleanup();
      }
    }
    return blank;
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
    else if (output instanceof Uint8Array && output.buffer instanceof ArrayBuffer) {
      transfer = [output.buffer];
    }
    response = { id, ok: true, output };
  } catch (error) {
    response = { id, ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response, transfer);
});
