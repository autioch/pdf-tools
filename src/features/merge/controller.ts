import { fileKind, readBytes } from '@lib/files';
import { createTextRecognizer, languageFor, type OcrLanguage, type TextRecognizer } from '@lib/ocr';
import { createPageRenderer, type PageRenderer } from '@lib/pdf-render';
import { createPdfWorker, type PdfWorkerClient } from '@lib/pdf-worker';
import { missingFeatures, ref } from '@lib/dom';
import { createId, createStore } from '@shared';
import { createIntake } from './intake';
import { ALL_PAGES } from './pages';
import { createSaver } from './save';
import { createSourceBytes } from './source-bytes';
import { newStamp } from './stamp';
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
  setView,
  setWatermark,
  unlockItem,
  type MergeItem,
  type MergeState,
} from './state';
import { createMergeView } from './view';

export interface MergeTool {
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

/** Wire state, view and PDF services together on a `[data-merge]` root element. */
export function mountMerge(root: HTMLElement, services: Partial<MergeServices> = {}): MergeTool {
  // Without these the tool would fail on the first file; say so up front instead.
  if (missingFeatures().length > 0) {
    ref(root, 'unsupported', HTMLElement).hidden = false;
    return { destroy() {} };
  }
  const {
    inspector = createPdfWorker(),
    merger = createPdfWorker(),
    renderer = createPageRenderer(),
    recognizer = createTextRecognizer(),
  } = services;
  /** The language picked last, or the browser's if it is one we can read. */
  let ocrLanguage: OcrLanguage = languageFor(navigator.language);
  const store = createStore(initialState);
  const intake = createIntake({
    store,
    inspector,
    renderer,
    showThumbnail: (id, image) => view.showThumbnail(id, image),
  });
  const sourceBytes = createSourceBytes({ store, renderer, recognizer, merger });
  const saver = createSaver({ store, inspector, merger, renderer, sourceBytes });
  /** Documents open in the renderer while their page grid is shown, by item id. */
  const pageDocuments = new Map<string, Promise<unknown>>();
  // The thumbnail opens and releases its own copy, so a grid never loses its document midway.
  const gridDocument = (id: string) => `${id}:pages`;

  /** Signature and stamp previews, set up when the first one is asked for. */
  let previews: Promise<StampPreviews> | undefined;
  const stampPreviews = () =>
    (previews ??= import('./stamp-image').then((images) => images.createStampPreviews(renderer)));

  /** "Compare": runs comparisons as files and pages change; loaded when the mode is chosen. */
  let comparer: Promise<{ sync(): void }> | undefined;
  const syncComparer = (state: MergeState) => {
    if (state.output !== 'compare') return;
    comparer ??= import('./comparer').then((module) => module.createComparer(renderer, store));
    void comparer.then((running) => running.sync());
  };

  const view = createMergeView(root, {
    onAdd(files) {
      const items: MergeItem[] = files.map((file) => ({
        id: createId(),
        file,
        pages: ALL_PAGES,
        status: 'checking',
      }));
      store.update((s) => addItems(s, items));
      for (const item of items) intake.check(item);
    },
    onUnlock(id, password) {
      store.update((s) => unlockItem(s, id, password));
      const item = store.get().items.find((candidate) => candidate.id === id);
      if (item?.status === 'checking') intake.check(item);
    },
    onRemove: (id) => store.update((s) => removeItem(s, id)),
    onDuplicate(id) {
      const copyId = createId();
      store.update((s) => duplicateItem(s, id, copyId));
      const copy = store.get().items.find((candidate) => candidate.id === copyId);
      if (copy) intake.thumbnail(copy);
    },
    onMove: (id, delta) => store.update((s) => moveItem(s, id, delta)),
    onMoveTo: (id, index) => store.update((s) => moveItemTo(s, id, index)),
    onPages: (id, pages) => store.update((s) => setPages(s, id, pages)),
    onLeaveOutBlank: (id) => store.update((s) => leaveOutBlank(s, id)),
    onSplit: (id, value) => store.update((s) => setSplit(s, id, value)),
    onOutput: (output) => store.update((s) => setOutput(s, output)),
    onImageFormat: (format) => store.update((s) => setImageFormat(s, format)),
    onImageDpi: (dpi) => store.update((s) => setImageDpi(s, dpi)),
    onView: (view) => store.update((s) => setView(s, view)),
    onShrink: (level) => store.update((s) => setShrink(s, level)),
    onKeepSharp: (keep) => store.update((s) => setKeepSharp(s, keep)),
    onPageSize: (size) => store.update((s) => setPageSize(s, size)),
    onPageNumbers: (position) => store.update((s) => setPageNumbers(s, position)),
    onFlatten: (flatten) => store.update((s) => setFlatten(s, flatten)),
    onWatermark: (patch) => store.update((s) => setWatermark(s, patch)),
    onMargins: (patch) => store.update((s) => setMargins(s, patch)),
    onProtect: (protect) => store.update((s) => setProtect(s, protect)),
    onPassword: (password) => store.update((s) => setPassword(s, password)),
    onRemoveRestrictions: (remove) => store.update((s) => setRemoveRestrictions(s, remove)),
    async onPageImage(id, page) {
      const item = store.get().items.find((candidate) => candidate.id === id);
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
    onImageFit(id, fit) {
      store.update((s) => setImageFit(s, id, fit));
      const item = store.get().items.find((candidate) => candidate.id === id);
      if (item?.status === 'checking') intake.check(item);
    },
    onOcr: (id, enabled) => store.update((s) => setOcr(s, id, enabled ? ocrLanguage : null)),
    onOcrLanguage(id, language) {
      ocrLanguage = language;
      store.update((s) => setOcr(s, id, language));
    },
    onRotate: (id, page) => store.update((s) => rotatePage(s, id, page)),
    async onStampFile(id, image) {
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
    onStamp: (id, patch) => store.update((s) => setStamp(s, id, patch)),
    async onStampPreview(id) {
      const item = store.get().items.find((candidate) => candidate.id === id);
      return item?.status === 'ready' ? (await stampPreviews()).preview(item) : null;
    },
    onPagesHidden(id) {
      if (pageDocuments.delete(id)) renderer.release(gridDocument(id));
    },
    onClear: () => store.update(clearItems),
    onMerge: (name, title, author) => void saver.save(name, title, author),
    onCancel: () => saver.cancel(),
  });

  const unsubscribe = store.subscribe((state) => {
    view.render(state);
    syncComparer(state);
    void previews?.then((stamps) => stamps.prune(state.items));
  });
  view.render(store.get());

  return {
    destroy() {
      unsubscribe();
      view.destroy();
      inspector.terminate();
      merger.terminate();
      renderer.terminate();
      recognizer.terminate();
    },
  };
}
