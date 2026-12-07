/// <reference lib="webworker" />
import { inspectPdf, mergePdfs, PdfError } from '@lib/pdf';
import type { OperationName, Operations, Request, Response, SerializedError } from './protocol';

declare const self: DedicatedWorkerGlobalScope;

const handlers: {
  [K in OperationName]: (input: Operations[K]['input']) => Promise<Operations[K]['output']>;
} = {
  inspect: (input) => inspectPdf(input),
  merge: ({ sources, options }) => mergePdfs(sources, options),
};

function serialize(error: unknown): SerializedError {
  if (error instanceof PdfError) {
    return {
      message: error.message,
      code: error.code,
      ...(error.source && { source: error.source }),
    };
  }
  return { message: error instanceof Error ? error.message : 'Unexpected error.' };
}

self.addEventListener('message', async (event: MessageEvent<Request>) => {
  const { id, op, input } = event.data;
  let response: Response;
  let transfer: Transferable[] = [];
  try {
    const handler = handlers[op] as (input: unknown) => Promise<unknown>;
    const output = await handler(input);
    if (output instanceof Uint8Array) transfer = [output.buffer];
    response = { id, ok: true, output };
  } catch (error) {
    response = { id, ok: false, error: serialize(error) };
  }
  self.postMessage(response, transfer);
});
