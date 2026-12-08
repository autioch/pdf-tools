import { isPdfFile, readBytes, saveBytes, toFilename } from '@lib/files';
import { createPageRenderer, type PageRenderer } from '@lib/pdf-render';
import { createPdfWorker, PdfWorkerError, type PdfWorkerClient } from '@lib/pdf-worker';
import { createId, createStore, errorMessage } from '@shared';
import {
  addItems,
  canMerge,
  clearItems,
  defaultName,
  initialState,
  isTooBig,
  itemPages,
  moveItem,
  moveItemTo,
  readyItems,
  removeItem,
  rotatePage,
  setItemStatus,
  setPages,
  setPhase,
  setProgress,
  unlockItem,
  type MergeItem,
} from './state';
import { ALL_PAGES } from './pages';
import { createMergeView } from './view';

export interface MergeTool {
  destroy(): void;
}

export interface MergeServices {
  /** Reads files as they are added. */
  readonly inspector: PdfWorkerClient;
  /** Merges. Separate from `inspector`, because canceling a merge kills its worker. */
  readonly merger: PdfWorkerClient;
  /** Draws thumbnails. */
  readonly renderer: PageRenderer;
}

/** Device pixels: the thumbnail is shown 64 CSS pixels wide, sharp on 2× screens. */
const THUMBNAIL_WIDTH = 128;
/** Device pixels for a page-grid tile (about 80 CSS pixels wide). */
const TILE_WIDTH = 176;

/** Wire state, view and PDF services together on a `[data-merge]` root element. */
export function mountMerge(root: HTMLElement, services: Partial<MergeServices> = {}): MergeTool {
  const {
    inspector: pdf = createPdfWorker(),
    merger = createPdfWorker(),
    renderer = createPageRenderer(),
  } = services;
  const store = createStore(initialState);
  let queue = Promise.resolve();
  let thumbnails = Promise.resolve();
  /** Documents open in the renderer while their page grid is shown, by item id. */
  const pageDocuments = new Map<string, Promise<unknown>>();
  // The thumbnail opens and releases its own copy, so a grid never loses its document midway.
  const gridDocument = (id: string) => `${id}:pages`;
  let mergeRun: AbortController | undefined;

  const check = async (item: MergeItem) => {
    try {
      if (isTooBig(item.file)) {
        const error = `“${item.file.name}” is too big to handle in a browser (over 1 GB).`;
        store.update((s) => setItemStatus(s, item.id, { status: 'error', error }));
        return;
      }
      if (!(await isPdfFile(item.file))) {
        store.update((s) =>
          setItemStatus(s, item.id, { status: 'error', error: 'This doesn’t look like a PDF.' }),
        );
        return;
      }
      const bytes = await readBytes(item.file);
      const { password } = item;
      const info = await pdf.run('inspect', { name: item.file.name, bytes, password });
      store.update((s) => setItemStatus(s, item.id, { status: 'ready', info }));
      // Thumbnails queue separately, so drawing them never holds up checking the next file.
      thumbnails = thumbnails.then(() => thumbnail(item));
    } catch (error) {
      if (error instanceof PdfWorkerError && error.code === 'encrypted') {
        store.update((s) => setItemStatus(s, item.id, { status: 'locked', error: null }));
        return;
      }
      if (error instanceof PdfWorkerError && error.code === 'wrong-password') {
        store.update((s) => setItemStatus(s, item.id, { status: 'locked', error: error.message }));
        return;
      }
      const message = errorMessage(error, 'Couldn’t read this file.');
      store.update((s) => setItemStatus(s, item.id, { status: 'error', error: message }));
    }
  };

  const thumbnail = async (item: MergeItem) => {
    if (!store.get().items.some((candidate) => candidate.id === item.id)) return;
    try {
      await renderer.open(item.id, await readBytes(item.file), item.password);
      view.showThumbnail(item.id, await renderer.render(item.id, 1, THUMBNAIL_WIDTH));
    } catch {
      view.showThumbnail(item.id, null);
    } finally {
      renderer.release(item.id);
    }
  };

  const enqueue = (item: MergeItem) => {
    // Keep the queue alive even if one check fails unexpectedly.
    queue = queue.then(() => check(item)).catch((error: unknown) => console.error(error));
  };

  const merge = async (rawName: string) => {
    const state = store.get();
    if (!canMerge(state)) return;
    const ready = readyItems(state);
    const filename = toFilename(rawName.trim() || defaultName(state), 'pdf', 'merged');
    store.update((s) => setPhase(s, { kind: 'merging' }));
    const run = new AbortController();
    mergeRun = run;
    try {
      const sources = await Promise.all(
        ready.map(async (item) => {
          const pages = itemPages(item);
          return {
            name: item.file.name,
            bytes: await readBytes(item.file),
            password: item.password,
            // canMerge guarantees a valid selection; the worker uses zero-based indices.
            pages:
              item.pages.mode === 'all' || !pages.ok
                ? undefined
                : pages.pages.map((page) => page - 1),
            rotations: Object.fromEntries(
              Object.entries(item.rotations ?? {}).map(([page, turn]) => [Number(page) - 1, turn]),
            ),
          };
        }),
      );
      const title = filename.replace(/\.pdf$/i, '');
      run.signal.throwIfAborted();
      const { bytes, report } = await merger.run(
        'merge',
        { sources, options: { title } },
        {
          signal: run.signal,
          onProgress: (progress) => store.update((s) => setProgress(s, progress)),
        },
      );
      saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
      store.update((s) => setPhase(s, { kind: 'done', filename, removed: report }));
    } catch (error) {
      if (run.signal.aborted) {
        store.update((s) => setPhase(s, { kind: 'canceled' }));
        return;
      }
      const message = errorMessage(
        error,
        ready.length === 1
          ? 'Couldn’t make the new PDF. Try again, or try a different page selection.'
          : 'Merging didn’t work. Try again, or remove files one by one to find the troublemaker.',
      );
      store.update((s) => setPhase(s, { kind: 'failed', message }));
    } finally {
      if (mergeRun === run) mergeRun = undefined;
    }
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
      for (const item of items) enqueue(item);
    },
    onUnlock(id, password) {
      store.update((s) => unlockItem(s, id, password));
      const item = store.get().items.find((candidate) => candidate.id === id);
      if (item?.status === 'checking') enqueue(item);
    },
    onRemove: (id) => store.update((s) => removeItem(s, id)),
    onMove: (id, delta) => store.update((s) => moveItem(s, id, delta)),
    onMoveTo: (id, index) => store.update((s) => moveItemTo(s, id, index)),
    onPages: (id, pages) => store.update((s) => setPages(s, id, pages)),
    async onPageImage(id, page) {
      const item = store.get().items.find((candidate) => candidate.id === id);
      if (!item) return null;
      try {
        let opened = pageDocuments.get(id);
        if (!opened) {
          opened = readBytes(item.file).then((bytes) =>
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
    onRotate: (id, page) => store.update((s) => rotatePage(s, id, page)),
    onPagesHidden(id) {
      if (pageDocuments.delete(id)) renderer.release(gridDocument(id));
    },
    onClear: () => store.update(clearItems),
    onMerge: (name) => void merge(name),
    onCancel: () => mergeRun?.abort(),
  });

  const unsubscribe = store.subscribe((state) => view.render(state));
  view.render(store.get());

  return {
    destroy() {
      unsubscribe();
      view.destroy();
      pdf.terminate();
      merger.terminate();
      renderer.terminate();
    },
  };
}
