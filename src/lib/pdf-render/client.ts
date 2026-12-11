import type {
  LabeledPage,
  PageRef,
  RenderOperationName,
  RenderOperations,
  RenderRequest,
  RenderResponse,
} from './protocol';

export interface PageRenderer {
  /** Load a document under `id`. Its bytes are transferred (detached). */
  open(id: string, bytes: Uint8Array, password?: string): Promise<{ pageCount: number }>;
  /** Draw page `page` (1-based) of an open document, `width` device pixels wide. */
  render(id: string, page: number, width: number): Promise<ImageBitmap>;
  /** Draw page `page` (1-based) of an open document at `scale` device pixels per PDF point. */
  renderAtScale(id: string, page: number, scale: number): Promise<ImageBitmap>;
  /**
   * Save page `page` (1-based) of an open document as a JPEG or PNG at `dpi`, turned `rotation`
   * degrees clockwise. Pages too large for a canvas come out at a lower resolution.
   */
  saveImage(
    id: string,
    page: number,
    options: { dpi: number; rotation: number; format: 'jpeg' | 'png' },
  ): Promise<Uint8Array>;
  /** A page's text as plain text, in lines, with the page turned `rotation` degrees. */
  layoutText(id: string, page: number, rotation: number): Promise<string>;
  /** A page's text, without whitespace, for comparing. */
  pageText(id: string, page: number): Promise<string>;
  /** How many pixels differ between two pages drawn at `dpi`; null for pages of different sizes. */
  difference(a: PageRef, b: PageRef, dpi: number): Promise<number | null>;
  /** Two pages side by side at `dpi` under their labels, changes on `b` in red, as a JPEG. */
  comparison(a: LabeledPage, b: LabeledPage, dpi: number): Promise<Uint8Array>;
  /** The pages (1-based) of an open document that have next to no ink on them. */
  blankPages(id: string): Promise<number[]>;
  /** Forget a document and free its memory. */
  release(id: string): void;
  terminate(): void;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

/** Spawn the page renderer. Its worker (pdf.js) loads lazily on first use. */
export function createPageRenderer(
  spawn: () => Worker = () =>
    new Worker(new URL('./render-worker.ts', import.meta.url), { type: 'module' }),
): PageRenderer {
  let worker: Worker | undefined;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const stop = (reason: unknown) => {
    for (const { reject } of pending.values()) reject(reason);
    pending.clear();
    worker?.terminate();
    worker = undefined;
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    worker = spawn();
    worker.addEventListener('message', (event: MessageEvent<RenderResponse>) => {
      const response = event.data;
      const entry = pending.get(response.id);
      if (!entry) return;
      pending.delete(response.id);
      if (response.ok) entry.resolve(response.output);
      else entry.reject(new Error(response.message));
    });
    // A crashed worker loses every open document, so start over with a fresh one.
    const crash = () => stop(new Error('The page renderer stopped.'));
    worker.addEventListener('error', crash);
    worker.addEventListener('messageerror', crash);
    return worker;
  };

  const call = <K extends RenderOperationName>(
    op: K,
    input: RenderOperations[K]['input'],
    transfer: Transferable[] = [],
  ): Promise<RenderOperations[K]['output']> => {
    const id = nextId++;
    const request: RenderRequest<K> = { id, op, input };
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      ensureWorker().postMessage(request, transfer);
    });
  };

  return {
    open: (id, bytes, password) =>
      call(
        'open',
        { id, bytes, password },
        bytes.buffer instanceof ArrayBuffer ? [bytes.buffer] : [],
      ),
    render: (id, page, width) => call('render', { id, page, width }),
    renderAtScale: (id, page, scale) => call('render', { id, page, width: 0, scale }),
    saveImage: (id, page, { dpi, rotation, format }) =>
      call('image', { id, page, scale: dpi / 72, rotation, type: `image/${format}` }),
    blankPages: (id) => call('blankPages', { id }),
    pageText: (id, page) => call('text', { id, page }),
    layoutText: (id, page, rotation) => call('layout', { id, page, rotation }),
    difference: (a, b, dpi) => call('difference', { a, b, scale: dpi / 72 }),
    comparison: (a, b, dpi) => call('comparison', { a, b, scale: dpi / 72 }),
    release(id) {
      if (worker) void call('release', { id }).catch(() => undefined);
    },
    terminate: () => stop(new Error('Page renderer terminated.')),
  };
}
