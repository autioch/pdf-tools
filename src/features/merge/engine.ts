import { fileKind, readBytes } from '@lib/files';
import { createTextRecognizer, languageFor, type OcrLanguage, type TextRecognizer } from '@lib/ocr';
import type { ImageFit, PageNumberPosition, PageSize } from '@lib/pdf';
import { createPageRenderer, type PageRenderer } from '@lib/pdf-render';
import { createPdfWorker, type PdfWorkerClient } from '@lib/pdf-worker';
import { createId, createStore } from '@shared';
import { createIntake } from './intake';
import { ALL_PAGES, type PageSelection } from './pages';
import { createSaver } from './save';
import { createSourceBytes } from './source-bytes';
import type { SplitSelection } from './split';
import { newStamp, type StampPatch } from './stamp';
import type { StampPreviews } from './stamp-image';
import {
  addItems,
  clearItems,
  duplicateItem,
  initialState,
  leaveOutBlank,
  moveItem,
  moveItemTo,
  pdfBlob,
  removeItem,
  rotatePage,
  setFlatten,
  setImageDpi,
  setImageFit,
  setImageFormat,
  setKeepSharp,
  setMargins,
  setOcr,
  setOutput,
  setPageNumbers,
  setPageSize,
  setPages,
  setPassword,
  setProtect,
  setRemoveRestrictions,
  setShrink,
  setSplit,
  setStamp,
  setWatermark,
  undoRemove,
  unlockItem,
  type ImageDpi,
  type ImageFormat,
  type MarginPatch,
  type MergeItem,
  type MergeState,
  type OutputMode,
  type ShrinkLevel,
  type WatermarkPatch,
} from './state';

/** Everything a view can ask the tool to do. Plain actions: no events, no DOM. */
export interface MergeActions {
  add(files: File[]): void;
  remove(id: string): void;
  /** Put back what the last "Remove" or "Clear all" took away. */
  undoRemove(): void;
  /** Copy a file's card, with its settings, right after it. */
  duplicate(id: string): void;
  move(id: string, delta: number): void;
  moveTo(id: string, index: number): void;
  setPages(id: string, pages: PageSelection): void;
  /** "Leave them out": drop the pages that look blank from a file's selection. */
  leaveOutBlank(id: string): void;
  setSplit(id: string, split: SplitSelection): void;
  /** Change how an image sits on its page. */
  setImageFit(id: string, fit: ImageFit): void;
  /** Text recognition turned on or off for a file, in the language picked last. */
  setOcr(id: string, enabled: boolean): void;
  /** The language of a file's text changed; later files start with it. */
  setOcrLanguage(id: string, language: OcrLanguage): void;
  /** An image chosen as a file's signature or stamp; resolves to a problem to show, if any. */
  useStampImage(id: string, image: File): Promise<string | null>;
  /** The signature or stamp settings changed, or (`null`) it was removed. */
  setStamp(id: string, patch: StampPatch | null): void;
  /** Draw the page that gets a file's signature or stamp, with it in place. */
  stampPreview(id: string): Promise<ImageBitmap | null>;
  setOutput(output: OutputMode): void;
  /** "Pages as images": JPEG or PNG. */
  setImageFormat(format: ImageFormat): void;
  /** "Pages as images": the resolution. */
  setImageDpi(dpi: ImageDpi): void;
  /** "Make it smaller" turned off (null) or set to a level. */
  setShrink(level: ShrinkLevel | null): void;
  /** "Keep diagrams and screenshots sharp" ticked or not. */
  setKeepSharp(keep: boolean): void;
  setPageSize(size: PageSize | null): void;
  setPageNumbers(position: PageNumberPosition | null): void;
  /** Any of the watermark settings changed. */
  setWatermark(patch: WatermarkPatch): void;
  /** Any of the margin settings changed. */
  setMargins(patch: MarginPatch): void;
  /** "Flatten forms and notes" ticked or not. */
  setFlatten(flatten: boolean): void;
  /** "Protect with a password" ticked or not. */
  setProtect(protect: boolean): void;
  /** The password for the result changed. */
  setPassword(password: string): void;
  /** "Remove the restrictions" ticked or not. */
  setRemoveRestrictions(remove: boolean): void;
  /** Draw one page (1-based) of a file for the page grid. */
  pageImage(id: string, page: number): Promise<ImageBitmap | null>;
  /** A file's page grid was closed: free the document it drew from. */
  releasePages(id: string): void;
  /** Turn one page (1-based) of a file a further 90° clockwise. */
  rotatePage(id: string, page: number): void;
  unlock(id: string, password: string): void;
  clear(): void;
  /** Save the result; empty strings mean the defaults (file name, title) or none (author). */
  save(filename: string, title: string, author: string): void;
  cancel(): void;
}

/** The tool without a view: its state, the actions that change it, and the workers behind them. */
export interface MergeEngine extends MergeActions {
  get(): MergeState;
  /** Called on every change of state. Returns the unsubscribe function. */
  subscribe(listener: (state: MergeState) => void): () => void;
  /** Called with each file's first-page thumbnail, or null when there is none. */
  onThumbnail(listener: (id: string, bitmap: ImageBitmap | null) => void): () => void;
  /** Stop the workers. */
  destroy(): void;
}

export interface MergeServices {
  /** Reads files as they are added. */
  readonly inspector: PdfWorkerClient;
  /** Merges. Separate from `inspector`, because canceling a merge kills its worker. */
  readonly merger: PdfWorkerClient;
  /** Draws thumbnails, page tiles and the pages to read text from. */
  readonly renderer: PageRenderer;
  /** Reads text in page images (OCR). */
  readonly recognizer: TextRecognizer;
}

/** Device pixels for a page-grid tile (about 80 CSS pixels wide). */
const TILE_WIDTH = 176;

export function createMergeEngine(services: Partial<MergeServices> = {}): MergeEngine {
  const {
    inspector = createPdfWorker(),
    merger = createPdfWorker(),
    renderer = createPageRenderer(),
    recognizer = createTextRecognizer(),
  } = services;
  /** The language picked last, or the browser's if it is one we can read. */
  let ocrLanguage: OcrLanguage = languageFor(navigator.language);
  const store = createStore(initialState);
  const thumbnailListeners = new Set<(id: string, bitmap: ImageBitmap | null) => void>();
  const intake = createIntake({
    store,
    inspector,
    renderer,
    showThumbnail(id, image) {
      for (const listener of thumbnailListeners) listener(id, image);
    },
  });
  const sourceBytes = createSourceBytes({ store, renderer, recognizer, merger });
  const saver = createSaver({ store, inspector, merger, renderer, sourceBytes });
  const find = (id: string) => store.get().items.find((candidate) => candidate.id === id);
  /** Documents open in the renderer while their page grid is shown, by item id. */
  const pageDocuments = new Map<string, Promise<unknown>>();
  // The thumbnail opens and releases its own copy, so a grid never loses its document midway.
  const gridDocument = (id: string) => `${id}:pages`;

  /** Signature and stamp previews, set up when the first one is asked for. */
  let previews: Promise<StampPreviews> | undefined;
  const stampPreviews = () =>
    (previews ??= import('./stamp-image').then((images) => images.createStampPreviews(renderer)));
  const unprune = store.subscribe((state) => {
    void previews?.then((stamps) => stamps.prune(state.items));
  });

  return {
    get: () => store.get(),
    subscribe: (listener) => store.subscribe(listener),
    onThumbnail(listener) {
      thumbnailListeners.add(listener);
      return () => thumbnailListeners.delete(listener);
    },
    add(files) {
      const items: MergeItem[] = files.map((file) => ({
        id: createId(),
        file,
        pages: ALL_PAGES,
        status: 'checking',
      }));
      store.update((s) => addItems(s, items));
      for (const item of items) intake.check(item);
    },
    unlock(id, password) {
      store.update((s) => unlockItem(s, id, password));
      const item = find(id);
      if (item?.status === 'checking') intake.check(item);
    },
    remove: (id) => store.update((s) => removeItem(s, id)),
    undoRemove() {
      const before = new Set(store.get().items.map((item) => item.id));
      store.update(undoRemove);
      // Their rows were thrown away with their thumbnails; a file still being read starts again.
      for (const item of store.get().items) {
        if (before.has(item.id)) continue;
        if (item.status === 'checking') intake.check(item);
        else if (item.status === 'ready') intake.thumbnail(item);
      }
    },
    duplicate(id) {
      const copyId = createId();
      store.update((s) => duplicateItem(s, id, copyId));
      const copy = find(copyId);
      if (copy) intake.thumbnail(copy);
    },
    move: (id, delta) => store.update((s) => moveItem(s, id, delta)),
    moveTo: (id, index) => store.update((s) => moveItemTo(s, id, index)),
    setPages: (id, pages) => store.update((s) => setPages(s, id, pages)),
    leaveOutBlank: (id) => store.update((s) => leaveOutBlank(s, id)),
    setSplit: (id, value) => store.update((s) => setSplit(s, id, value)),
    setOutput: (output) => store.update((s) => setOutput(s, output)),
    setImageFormat: (format) => store.update((s) => setImageFormat(s, format)),
    setImageDpi: (dpi) => store.update((s) => setImageDpi(s, dpi)),
    setShrink: (level) => store.update((s) => setShrink(s, level)),
    setKeepSharp: (keep) => store.update((s) => setKeepSharp(s, keep)),
    setPageSize: (size) => store.update((s) => setPageSize(s, size)),
    setPageNumbers: (position) => store.update((s) => setPageNumbers(s, position)),
    setFlatten: (flatten) => store.update((s) => setFlatten(s, flatten)),
    setWatermark: (patch) => store.update((s) => setWatermark(s, patch)),
    setMargins: (patch) => store.update((s) => setMargins(s, patch)),
    setProtect: (protect) => store.update((s) => setProtect(s, protect)),
    setPassword: (password) => store.update((s) => setPassword(s, password)),
    setRemoveRestrictions: (remove) => store.update((s) => setRemoveRestrictions(s, remove)),
    async pageImage(id, page) {
      const item = find(id);
      if (!item) return null;
      try {
        let opened = pageDocuments.get(id);
        if (!opened) {
          opened = readBytes(pdfBlob(item)).then((bytes) =>
            renderer.open(gridDocument(id), bytes, item.password),
          );
          pageDocuments.set(id, opened);
        }
        await opened;
        return await renderer.render(gridDocument(id), page, TILE_WIDTH);
      } catch {
        return null;
      }
    },
    releasePages(id) {
      if (pageDocuments.delete(id)) renderer.release(gridDocument(id));
    },
    setImageFit(id, fit) {
      store.update((s) => setImageFit(s, id, fit));
      const item = find(id);
      if (item?.status === 'checking') intake.check(item);
    },
    setOcr: (id, enabled) => store.update((s) => setOcr(s, id, enabled ? ocrLanguage : null)),
    setOcrLanguage(id, language) {
      ocrLanguage = language;
      store.update((s) => setOcr(s, id, language));
    },
    rotatePage: (id, page) => store.update((s) => rotatePage(s, id, page)),
    async useStampImage(id, image) {
      const kind = await fileKind(image);
      const unreadable = `Couldn’t use “${image.name}”. Choose a PNG or JPEG image.`;
      if (kind !== 'png' && kind !== 'jpeg') return unreadable;
      try {
        (await createImageBitmap(image)).close();
      } catch {
        return unreadable;
      }
      store.update((s) => setStamp(s, id, newStamp(image)));
      return null;
    },
    setStamp: (id, patch) => store.update((s) => setStamp(s, id, patch)),
    async stampPreview(id) {
      const item = find(id);
      return item?.status === 'ready' ? (await stampPreviews()).preview(item) : null;
    },
    clear: () => store.update(clearItems),
    save: (name, title, author) => void saver.save(name, title, author),
    cancel: () => saver.cancel(),
    destroy() {
      unprune();
      thumbnailListeners.clear();
      inspector.terminate();
      merger.terminate();
      renderer.terminate();
      recognizer.terminate();
    },
  };
}
