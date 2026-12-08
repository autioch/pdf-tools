import { OUT_OF_MEMORY } from './messages';
import type { OperationName, Operations, Request, Response, SerializedError } from './protocol';

/**
 * Error raised by a worker operation. Mirrors `PdfError` from `@lib/pdf` without
 * importing it at runtime — that would pull pdf-lib into the main-thread bundle.
 */
export class PdfWorkerError extends Error {
  override readonly name = 'PdfWorkerError';
  readonly code: SerializedError['code'];
  readonly source: SerializedError['source'];

  constructor({ message, code, source }: SerializedError) {
    super(message);
    this.code = code;
    this.source = source;
  }
}

export interface PdfWorkerClient {
  /** Run a PDF operation off the main thread. Input byte buffers are transferred (detached). */
  run<K extends OperationName>(
    op: K,
    input: Operations[K]['input'],
  ): Promise<Operations[K]['output']>;
  terminate(): void;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

function collectTransfers(input: unknown): Transferable[] {
  const buffers = new Set<ArrayBuffer>();
  const visit = (value: unknown) => {
    if (value instanceof Uint8Array && value.buffer instanceof ArrayBuffer)
      buffers.add(value.buffer);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(input);
  return [...buffers];
}

/** Spawn a dedicated PDF worker. The worker is created lazily on first use. */
export function createPdfWorker(
  spawn: () => Worker = () =>
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
): PdfWorkerClient {
  let worker: Worker | undefined;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const failAll = (reason: unknown) => {
    for (const { reject } of pending.values()) reject(reason);
    pending.clear();
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    worker = spawn();
    worker.addEventListener('message', (event: MessageEvent<Response>) => {
      const response = event.data;
      const entry = pending.get(response.id);
      if (!entry) return;
      pending.delete(response.id);
      if (response.ok) entry.resolve(response.output);
      else entry.reject(new PdfWorkerError(response.error));
    });
    // A worker the browser killed (usually out of memory) or a reply that couldn't be
    // deserialized leaves pending calls hanging: fail them and start fresh next time.
    const crash = () => {
      failAll(new PdfWorkerError({ message: OUT_OF_MEMORY, code: 'too-large' }));
      worker?.terminate();
      worker = undefined;
    };
    worker.addEventListener('error', crash);
    worker.addEventListener('messageerror', crash);
    return worker;
  };

  return {
    run(op, input) {
      const id = nextId++;
      const request: Request = { id, op, input };
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
        ensureWorker().postMessage(request, collectTransfers(input));
      });
    },
    terminate() {
      failAll(new Error('PDF worker terminated.'));
      worker?.terminate();
      worker = undefined;
    },
  };
}
