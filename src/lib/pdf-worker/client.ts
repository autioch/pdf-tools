import { LOAD_FAILED, OUT_OF_MEMORY } from './messages';
import type {
  OperationName,
  Operations,
  Request,
  SerializedError,
  WorkerMessage,
} from './protocol';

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

export interface RunOptions<K extends OperationName> {
  /** Called with each progress update the operation reports. */
  readonly onProgress?: (progress: Operations[K]['progress']) => void;
  /**
   * Aborting stops the worker mid-job: the call rejects with an `AbortError` `DOMException`,
   * and so does every other call still running on this client. The next call starts a fresh
   * worker.
   */
  readonly signal?: AbortSignal;
}

export interface PdfWorkerClient {
  /** Run a PDF operation off the main thread. Input byte buffers are transferred (detached). */
  run<K extends OperationName>(
    op: K,
    input: Operations[K]['input'],
    options?: RunOptions<K>,
  ): Promise<Operations[K]['output']>;
  terminate(): void;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  progress?: ((value: never) => void) | undefined;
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

  const stop = (reason: unknown) => {
    failAll(reason);
    worker?.terminate();
    worker = undefined;
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    worker = spawn();
    let started = false;
    worker.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
      const response = event.data;
      started = true;
      if ('ready' in response) return;
      const entry = pending.get(response.id);
      if (!entry) return;
      if ('progress' in response) {
        entry.progress?.(response.progress as never);
        return;
      }
      pending.delete(response.id);
      if (response.ok) entry.resolve(response.output);
      else entry.reject(new PdfWorkerError(response.error));
    });
    // A worker the browser killed (usually out of memory) or a reply that couldn't be
    // deserialized leaves pending calls hanging: fail them and start fresh next time. Before
    // its first message the script itself didn't load, which is a different problem.
    const crash = () => stop(new PdfWorkerError({ message: OUT_OF_MEMORY, code: 'too-large' }));
    worker.addEventListener('error', () =>
      started ? crash() : stop(new PdfWorkerError({ message: LOAD_FAILED })),
    );
    worker.addEventListener('messageerror', crash);
    return worker;
  };

  return {
    run(op, input, { onProgress, signal } = {}) {
      const id = nextId++;
      const request: Request = { id, op, input };
      return new Promise((resolve, reject) => {
        signal?.throwIfAborted();
        const settle =
          <T>(finish: (value: T) => void) =>
          (value: T) => {
            signal?.removeEventListener('abort', onAbort);
            finish(value);
          };
        // pdf-lib can't be interrupted from inside, so stopping means killing the worker.
        const onAbort = () => stop(signal?.reason);
        signal?.addEventListener('abort', onAbort, { once: true });
        pending.set(id, {
          resolve: settle(resolve as (value: unknown) => void),
          reject: settle(reject),
          progress: onProgress,
        });
        ensureWorker().postMessage(request, collectTransfers(input));
      });
    },
    terminate() {
      stop(new Error('PDF worker terminated.'));
    },
  };
}
