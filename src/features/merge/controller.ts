import { isPdfFile, readBytes, saveBytes, toFilename } from '@lib/files';
import { createPdfWorker, type PdfWorkerClient } from '@lib/pdf-worker';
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
  readyItems,
  removeItem,
  setItemStatus,
  setPages,
  setPhase,
  type MergeItem,
} from './state';
import { ALL_PAGES } from './pages';
import { createMergeView } from './view';

export interface MergeTool {
  destroy(): void;
}

/** Wire state, view and PDF services together on a `[data-merge]` root element. */
export function mountMerge(root: HTMLElement, pdf: PdfWorkerClient = createPdfWorker()): MergeTool {
  const store = createStore(initialState);
  let queue = Promise.resolve();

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
      const info = await pdf.run('inspect', { name: item.file.name, bytes });
      store.update((s) => setItemStatus(s, item.id, { status: 'ready', info }));
    } catch (error) {
      const message = errorMessage(error, 'Couldn’t read this file.');
      store.update((s) => setItemStatus(s, item.id, { status: 'error', error: message }));
    }
  };

  const merge = async (rawName: string) => {
    const state = store.get();
    if (!canMerge(state)) return;
    const ready = readyItems(state);
    const filename = toFilename(rawName.trim() || defaultName(state), 'pdf', 'merged');
    store.update((s) => setPhase(s, { kind: 'merging' }));
    try {
      const sources = await Promise.all(
        ready.map(async (item) => {
          const pages = itemPages(item);
          return {
            name: item.file.name,
            bytes: await readBytes(item.file),
            // canMerge guarantees a valid selection; the worker uses zero-based indices.
            pages:
              item.pages.mode === 'all' || !pages.ok
                ? undefined
                : pages.pages.map((page) => page - 1),
          };
        }),
      );
      const title = filename.replace(/\.pdf$/i, '');
      const { bytes, report } = await pdf.run('merge', { sources, options: { title } });
      saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
      store.update((s) => setPhase(s, { kind: 'done', filename, removed: report }));
    } catch (error) {
      const message = errorMessage(
        error,
        ready.length === 1
          ? 'Couldn’t make the new PDF. Try again, or try a different page selection.'
          : 'Merging didn’t work. Try again, or remove files one by one to find the troublemaker.',
      );
      store.update((s) => setPhase(s, { kind: 'failed', message }));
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
      for (const item of items) {
        // Keep the queue alive even if one check fails unexpectedly.
        queue = queue.then(() => check(item)).catch((error: unknown) => console.error(error));
      }
    },
    onRemove: (id) => store.update((s) => removeItem(s, id)),
    onMove: (id, delta) => store.update((s) => moveItem(s, id, delta)),
    onPages: (id, pages) => store.update((s) => setPages(s, id, pages)),
    onClear: () => store.update(clearItems),
    onMerge: (name) => void merge(name),
  });

  const unsubscribe = store.subscribe((state) => view.render(state));
  view.render(store.get());

  return {
    destroy() {
      unsubscribe();
      view.destroy();
      pdf.terminate();
    },
  };
}
