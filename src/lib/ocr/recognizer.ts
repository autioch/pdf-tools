import type { Worker as Tesseract } from 'tesseract.js';

/** Languages whose data ships with the site (`scripts/copy-ocr-assets.mjs`). */
export type OcrLanguage = 'eng' | 'pol';

export interface TextRecognizer {
  /**
   * Load the engine and `language`'s data, if not loaded yet: the first time, a download of a
   * few megabytes. Rejects with an `AbortError` when `signal` aborts.
   */
  prepare(language: OcrLanguage, signal?: AbortSignal): Promise<void>;
  /**
   * Read the text in `image`, a page drawn at `dpi`, and return it as a one-page PDF of
   * invisible text the size of the image. Rejects with an `AbortError` when `signal` aborts.
   */
  textLayer(
    image: ImageBitmap,
    dpi: number,
    language: OcrLanguage,
    signal?: AbortSignal,
  ): Promise<Uint8Array>;
  /** Stop the engine and free its memory. The next call starts a fresh one. */
  terminate(): void;
}

/** tesseract.js's "LSTM only" engine mode: the only model in the files we ship. */
const LSTM_ONLY = 1;

/** OCR with tesseract.js, loaded on first use from `base` on our own origin. */
export function createTextRecognizer(base = '/ocr/'): TextRecognizer {
  let engine: Promise<Tesseract> | undefined;
  let loaded: OcrLanguage | undefined;
  // Counts terminations. A job sent to a terminated engine fails outside any promise we hold
  // (tesseract.js posts to a null worker), so each call checks this before sending one.
  let generation = 0;
  const checkAlive = (started: number) => {
    if (generation !== started) throw new DOMException('OCR was stopped.', 'AbortError');
  };

  const start = async (language: OcrLanguage): Promise<Tesseract> => {
    const { createWorker } = await import('tesseract.js');
    return createWorker(language, LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base,
      // Its defaults fetch from a CDN and wrap the worker in a blob: URL; the CSP allows neither.
      workerBlobURL: false,
      // The service worker already keeps these files; IndexedDB would hold a second copy.
      cacheMethod: 'none',
    });
  };

  const ready = async (language: OcrLanguage): Promise<Tesseract> => {
    const started = generation;
    if (!engine) {
      const starting = start(language);
      engine = starting;
      loaded = language;
      starting.catch(() => {
        if (engine === starting) engine = undefined;
      });
    }
    const worker = await engine;
    checkAlive(started);
    if (loaded !== language) {
      await worker.reinitialize(language, LSTM_ONLY);
      checkAlive(started);
      loaded = language;
    }
    return worker;
  };

  const terminate = () => {
    generation += 1;
    const running = engine;
    engine = undefined;
    loaded = undefined;
    void running?.then((worker) => worker.terminate()).catch(() => undefined);
  };

  const recognize = async (image: ImageBitmap, dpi: number, language: OcrLanguage) => {
    const started = generation;
    const worker = await ready(language);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is not available.');
    context.drawImage(image, 0, 0);
    // Encoded here rather than by tesseract.js, which would wait inside the call, after our check.
    const png = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
    checkAlive(started);
    // Sizes the text to the page; without it tesseract guesses from the pixels.
    await worker.setParameters({ user_defined_dpi: String(Math.round(dpi)) });
    checkAlive(started);
    const { data } = await worker.recognize(
      // Its browser build takes encoded bytes as they are; the types only name Node's Buffer.
      png as unknown as Parameters<Tesseract['recognize']>[0],
      { pdfTitle: 'OCR', pdfTextOnly: true },
      { pdf: true, text: false, blocks: false, hocr: false, tsv: false },
    );
    if (!data.pdf) throw new Error('OCR returned no PDF.');
    return new Uint8Array(data.pdf);
  };

  /** Run `job`, ending it early when `signal` aborts. */
  const abortable = <T>(job: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    if (!signal) return job();
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      // tesseract.js can't stop a single job, so stopping means ending the engine.
      const abort = () => {
        terminate();
        reject(signal.reason as Error);
      };
      signal.addEventListener('abort', abort, { once: true });
      job()
        .then(resolve, reject)
        .finally(() => signal.removeEventListener('abort', abort));
    });
  };

  return {
    prepare: (language, signal) => abortable(async () => void (await ready(language)), signal),
    textLayer: (image, dpi, language, signal) =>
      abortable(() => recognize(image, dpi, language), signal),
    terminate,
  };
}
