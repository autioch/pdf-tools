/// <reference lib="webworker" />
import {
  addTextLayers,
  imageToPdf,
  inspectPdf,
  isOutOfMemory,
  PdfError,
  reportPdf,
  splitPdf,
  startMerge,
  type MergeSession,
} from '@lib/pdf';
import { encodeImage } from './image-encoder';
import { drawText } from './text-drawer';
import { OUT_OF_MEMORY } from './messages';
import { tiffPages } from './tiff-pages';
import type {
  OperationName,
  Operations,
  ReadyMessage,
  Request,
  Response,
  SerializedError,
} from './protocol';

declare const self: DedicatedWorkerGlobalScope;

/** The merge being fed one source at a time, if any. */
let session: MergeSession | undefined;

const currentMerge = (): MergeSession => {
  if (!session) throw new Error('No merge in progress.');
  return session;
};

const handlers: {
  [K in OperationName]: (input: Operations[K]['input']) => Promise<Operations[K]['output']>;
} = {
  inspect: (input) => inspectPdf(input),
  report: (input) => reportPdf(input),
  mergeStart: async ({ options }) => {
    session = await startMerge(options, { encodeImage, drawText });
    return undefined;
  },
  mergeAdd: async (source) => {
    await currentMerge().add(source);
    return undefined;
  },
  mergeFinish: async () => {
    const finishing = currentMerge();
    session = undefined;
    return finishing.finish();
  },
  split: (input) => splitPdf(input, { encodeImage, drawText }),
  image: (input) => imageToPdf(input),
  tiff: async ({ name, bytes, fit }) => {
    let images;
    try {
      images = await tiffPages(bytes);
    } catch (error) {
      if (isOutOfMemory(error)) throw error;
      throw new PdfError('invalid', `Couldn’t read the TIFF image “${name}”.`, name, {
        cause: error,
      });
    }
    return imageToPdf({ name, images, fit });
  },
  textLayer: (input) => addTextLayers(input),
};

function serialize(error: unknown): SerializedError {
  if (error instanceof PdfError) {
    return {
      message: error.message,
      code: error.code,
      ...(error.source && { source: error.source }),
    };
  }
  if (isOutOfMemory(error)) return { message: OUT_OF_MEMORY, code: 'too-large' };
  return { message: error instanceof Error ? error.message : 'Unexpected error.' };
}

/** Byte buffers in a result (top level, a property, or a list in a property), moved not copied. */
function outputBuffers(output: unknown): Transferable[] {
  const values = output instanceof Uint8Array ? [output] : Object.values(output ?? {});
  return values
    .flatMap((value: unknown) => (Array.isArray(value) ? (value as unknown[]) : [value]))
    .filter((value) => value instanceof Uint8Array)
    .map((bytes) => bytes.buffer);
}

self.addEventListener('message', async (event: MessageEvent<Request>) => {
  const { id, op, input } = event.data;
  let response: Response;
  let transfer: Transferable[] = [];
  try {
    const handler = handlers[op] as (input: unknown) => Promise<unknown>;
    const output = await handler(input);
    transfer = outputBuffers(output);
    response = { id, ok: true, output };
  } catch (error) {
    response = { id, ok: false, error: serialize(error) };
  }
  self.postMessage(response, transfer);
});

const ready: ReadyMessage = { ready: true };
self.postMessage(ready);
