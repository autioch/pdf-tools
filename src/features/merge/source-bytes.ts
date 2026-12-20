/** An item's PDF bytes for saving, with a text layer read from its pages first if asked. */
import { readBytes } from '@lib/files';
import { OCR_LANGUAGES, languagesOnDevice, type TextRecognizer } from '@lib/ocr';
import type { PageRenderer } from '@lib/pdf-render';
import type { PdfWorkerClient } from '@lib/pdf-worker';
import type { Store } from '@shared';
import { ocrPages, pdfBlob, setProgress, type MergeState, type ReadyItem } from './state';

/** Text recognition works best on pages drawn at 300 dpi. */
const OCR_DPI = 300;

/** An item's bytes and the password they open with. */
export type SourceBytes = (
  item: ReadyItem,
  signal: AbortSignal,
) => Promise<{ bytes: Uint8Array; password: string | undefined }>;

interface SourceServices {
  readonly store: Store<MergeState>;
  readonly renderer: PageRenderer;
  readonly recognizer: TextRecognizer;
  readonly merger: PdfWorkerClient;
}

/**
 * With text recognition on, an item's pages are drawn at 300 dpi, read, and their text laid
 * over them; the result opens without a password. Otherwise its bytes as they are.
 */
export function createSourceBytes({
  store,
  renderer,
  recognizer,
  merger,
}: SourceServices): SourceBytes {
  return async (item, signal) => {
    const bytes = await readBytes(pdfBlob(item));
    const language = item.ocr;
    if (!language) return { bytes, password: item.password };
    const pages = ocrPages(item, store.get().output);
    store.update((s) => setProgress(s, { stage: 'ocr-setup', name: item.file.name }));
    const { name } = OCR_LANGUAGES[language];
    const needsInternet = `Reading ${name} text needs the internet the first time, to download it. Connect and try again; after that it works offline.`;
    // Offline, a language that isn't kept can't load: say so before the engine tries.
    if (!navigator.onLine && !(await languagesOnDevice()).has(language)) {
      throw new Error(needsInternet);
    }
    try {
      await recognizer.prepare(language, signal);
    } catch (error) {
      if (signal.aborted || (await languagesOnDevice()).has(language)) throw error;
      throw new Error(needsInternet, { cause: error });
    }
    const id = `${item.id}:ocr`;
    await renderer.open(id, await readBytes(pdfBlob(item)), item.password);
    try {
      const layers = [];
      for (const [done, page] of pages.entries()) {
        signal.throwIfAborted();
        store.update((s) =>
          setProgress(s, { stage: 'ocr', name: item.file.name, done, total: pages.length }),
        );
        const image = await renderer.renderAtScale(id, page, OCR_DPI / 72);
        try {
          const pdf = await recognizer.textLayer(image, OCR_DPI, language, signal);
          layers.push({ page: page - 1, pdf });
        } finally {
          image.close();
        }
      }
      const source = { name: item.file.name, bytes, password: item.password };
      const searchable = await merger.run('textLayer', { source, layers }, { signal });
      return { bytes: searchable, password: undefined };
    } finally {
      renderer.release(id);
    }
  };
}
