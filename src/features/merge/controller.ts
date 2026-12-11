import {
  createZip,
  fileKind,
  officeKind,
  ImageDecodeError,
  prepareImage,
  readBytes,
  saveBytes,
  toFilename,
  type FileKind,
} from '@lib/files';
import {
  OCR_LANGUAGES,
  createTextRecognizer,
  languageFor,
  languagesOnDevice,
  type OcrLanguage,
  type TextRecognizer,
} from '@lib/ocr';
import type { SanitizeReport } from '@lib/pdf';
import { createPageRenderer, type PageRenderer } from '@lib/pdf-render';
import { createPdfWorker, PdfWorkerError, type PdfWorkerClient } from '@lib/pdf-worker';
import { missingFeatures, ref } from '@lib/dom';
import { createId, createStore, errorMessage } from '@shared';
import {
  addItems,
  canMerge,
  clearItems,
  duplicateItem,
  defaultName,
  initialState,
  isTooBig,
  itemPages,
  itemParts,
  moveItem,
  moveItemTo,
  ocrPages,
  pdfBlob,
  readyItems,
  removeItem,
  rotatePage,
  setOutput,
  setImageFormat,
  setImageDpi,
  outputExtension,
  pageImageName,
  pageImages,
  setShrink,
  setKeepSharp,
  setPageNumbers,
  setPageSize,
  setFlatten,
  setWatermark,
  setStamp,
  outputWatermark,
  outputMargins,
  setMargins,
  setProtect,
  setPassword,
  outputPassword,
  setRemoveRestrictions,
  keepsRestrictions,
  setView,
  SHRINK,
  setSplit,
  setImageFit,
  setItemStatus,
  setOcr,
  setPages,
  setBlankPages,
  leaveOutBlank,
  setPhase,
  setReport,
  setProgress,
  signedNames,
  unlockItem,
  type MergeItem,
  type MergeState,
  type ReadyItem,
} from './state';
import { officeAdvice } from './office';
import { newStamp } from './stamp';
import type { StampPreviews } from './stamp-image';
import { ALL_PAGES } from './pages';
import { partFilename, sumReports, uniqueNames } from './split';
import { createMergeView } from './view';

/** Title and author typed for the result; undefined = default title, no author. */
interface Metadata {
  readonly title: string | undefined;
  readonly author: string | undefined;
}

const undecodable = (kind: FileKind): string => {
  if (kind === 'heic') return 'This browser can’t read HEIC images. Convert them to JPEG first.';
  if (kind === 'webp') return 'This browser can’t read WebP images. Convert them to JPEG first.';
  if (kind === 'avif') return 'This browser can’t read AVIF images. Convert them to JPEG first.';
  return 'Couldn’t read this image.';
};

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

/** Longer files aren't checked for blank pages: drawing every page would take too long. */
const BLANK_CHECK_PAGES = 200;

/** Device pixels: the thumbnail is shown 64 CSS pixels wide, sharp on 2× screens. */
const THUMBNAIL_WIDTH = 128;
/** Device pixels for a page-grid tile (about 80 CSS pixels wide). */
const TILE_WIDTH = 176;
/** Text recognition works best on pages drawn at 300 dpi. */
const OCR_DPI = 300;

/** Wire state, view and PDF services together on a `[data-merge]` root element. */
export function mountMerge(root: HTMLElement, services: Partial<MergeServices> = {}): MergeTool {
  // Without these the tool would fail on the first file; say so up front instead.
  if (missingFeatures().length > 0) {
    ref(root, 'unsupported', HTMLElement).hidden = false;
    return { destroy() {} };
  }
  const {
    inspector: pdf = createPdfWorker(),
    merger = createPdfWorker(),
    renderer = createPageRenderer(),
    recognizer = createTextRecognizer(),
  } = services;
  /** The language picked last, or the browser's if it is one we can read. */
  let ocrLanguage: OcrLanguage = languageFor(navigator.language);
  const store = createStore(initialState);
  let queue = Promise.resolve();
  let thumbnails = Promise.resolve();
  let blankChecks = Promise.resolve();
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
      const kind = await fileKind(item.file);
      if (kind === 'unknown') {
        const office = await officeKind(item.file);
        const error = office ? officeAdvice(office) : 'This doesn’t look like a PDF or an image.';
        store.update((s) => setItemStatus(s, item.id, { status: 'error', error }));
        return;
      }
      const converted = kind === 'pdf' ? undefined : await convertImage(item, kind);
      const bytes = await readBytes(converted ?? item.file);
      const { password } = item;
      const info = await pdf.run('inspect', { name: item.file.name, bytes, password });
      store.update((s) => setItemStatus(s, item.id, { status: 'ready', info, converted }));
      // Thumbnails queue separately, so drawing them never holds up checking the next file.
      thumbnails = thumbnails.then(() => thumbnail(item));
      // After the thumbnails queued so far: they're what the visitor sees first.
      if (!converted && info.pageCount > 1 && info.pageCount <= BLANK_CHECK_PAGES) {
        const after = thumbnails;
        blankChecks = blankChecks.then(() => after).then(() => checkBlank(item));
      }
    } catch (error) {
      if (error instanceof ImageDecodeError) {
        const message = undecodable(error.kind);
        store.update((s) => setItemStatus(s, item.id, { status: 'error', error: message }));
        return;
      }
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

  /** Turn an image into a PDF (a page for each page of a TIFF), kept in memory as a Blob. */
  const convertImage = async (item: MergeItem, kind: Exclude<FileKind, 'pdf' | 'unknown'>) => {
    const name = item.file.name;
    const fit = item.fit ?? 'a4';
    // Browsers can't decode TIFF, so the worker does it, with a decoder it loads on first use.
    const bytes =
      kind === 'tiff'
        ? await pdf.run('tiff', { name, bytes: await readBytes(item.file), fit })
        : await pdf.run('image', { name, images: [await prepareImage(item.file, kind)], fit });
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
  };

  const thumbnail = async (checked: MergeItem) => {
    const item = store.get().items.find((candidate) => candidate.id === checked.id);
    if (!item) return;
    try {
      await renderer.open(item.id, await readBytes(pdfBlob(item)), item.password);
      view.showThumbnail(item.id, await renderer.render(item.id, 1, THUMBNAIL_WIDTH));
    } catch {
      view.showThumbnail(item.id, null);
    } finally {
      renderer.release(item.id);
    }
  };

  const checkBlank = async (checked: MergeItem) => {
    const item = store.get().items.find((candidate) => candidate.id === checked.id);
    if (item?.status !== 'ready') return;
    const id = `${item.id}:blank`;
    try {
      await renderer.open(id, await readBytes(pdfBlob(item)), item.password);
      const blank = await renderer.blankPages(id);
      store.update((s) => setBlankPages(s, item.id, blank));
    } catch {
      // Only a suggestion: a file that won't draw simply gets none.
    } finally {
      renderer.release(id);
    }
  };

  const enqueue = (item: MergeItem) => {
    // Keep the queue alive even if one check fails unexpectedly.
    queue = queue.then(() => check(item)).catch((error: unknown) => console.error(error));
  };

  const compression = () => {
    const level = store.get().shrink;
    return level ? { ...SHRINK[level], keepSharp: store.get().keepSharp } : undefined;
  };

  /**
   * An item's PDF bytes for saving. With text recognition on, its pages are drawn at 300 dpi,
   * read, and their text laid over them first; the result opens without a password.
   */
  const sourceBytes = async (item: ReadyItem, signal: AbortSignal) => {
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

  /** Signature and stamp previews, set up when the first one is asked for. */
  let previews: Promise<StampPreviews> | undefined;
  const stampPreviews = () =>
    (previews ??= import('./stamp-image').then((images) => images.createStampPreviews(renderer)));

  /** An item's signature or stamp as the PDF worker takes it, or undefined. */
  const stampSource = async (item: ReadyItem) =>
    item.stamp ? (await import('./stamp-image')).stampSource(item) : undefined;

  /** The worker counts pages from 0; the UI from 1. */
  const zeroBasedRotations = (item: MergeItem) =>
    Object.fromEntries(
      Object.entries(item.rotations ?? {}).map(([page, turn]) => [Number(page) - 1, turn]),
    );

  /** Run one save, with cancel and the shared done, canceled and failed endings. */
  const save = async (
    work: (signal: AbortSignal) => Promise<void>,
    failure: string,
  ): Promise<void> => {
    store.update((s) => setPhase(s, { kind: 'merging' }));
    const run = new AbortController();
    mergeRun = run;
    try {
      await work(run.signal);
    } catch (error) {
      if (run.signal.aborted) {
        store.update((s) => setPhase(s, { kind: 'canceled' }));
        return;
      }
      store.update((s) => setPhase(s, { kind: 'failed', message: errorMessage(error, failure) }));
    } finally {
      if (mergeRun === run) mergeRun = undefined;
    }
  };

  /** Input and output sizes for the done message, when the user asked for a smaller file. */
  const sizes = (ready: readonly ReadyItem[], after: number) =>
    store.get().shrink
      ? { before: ready.reduce((sum, item) => sum + item.file.size, 0), after }
      : undefined;

  const split = async (ready: readonly ReadyItem[], filename: string, meta: Metadata) =>
    save(async (signal) => {
      const entries: { name: string; data: Uint8Array }[] = [];
      const reports: SanitizeReport[] = [];
      for (const [done, item] of ready.entries()) {
        store.update((s) => setProgress(s, { stage: 'reading', done, total: ready.length }));
        const parts = itemParts(item);
        // canMerge guarantees valid parts.
        if (!parts.ok) continue;
        const { bytes, password } = await sourceBytes(item, signal);
        store.update((s) => setProgress(s, { stage: 'reading', done, total: ready.length }));
        signal.throwIfAborted();
        const source = {
          name: item.file.name,
          bytes,
          password,
          rotations: zeroBasedRotations(item),
          stamp: await stampSource(item),
        };
        const result = await merger.run(
          'split',
          {
            source,
            parts: parts.parts.map((part) => part.map((page) => page - 1)),
            compress: compression(),
            password: outputPassword(store.get()),
            removeRestrictions: store.get().removeRestrictions,
            title: meta.title,
            // Parts of every file are numbered in one run, as they sit in the ZIP.
            firstPart: entries.length + 1,
            author: meta.author,
            pageSize: store.get().pageSize ?? undefined,
            pageNumbers: store.get().pageNumbers ?? undefined,
            watermark: outputWatermark(store.get()),
            margins: outputMargins(store.get()),
            flatten: store.get().flatten,
          },
          { signal },
        );
        reports.push(result.report);
        result.files.forEach((data, index) => {
          const pages = parts.parts[index] ?? [];
          entries.push({ name: partFilename(item.file.name, pages, index), data });
        });
      }
      store.update((s) =>
        setProgress(s, { stage: 'saving', done: ready.length, total: ready.length }),
      );
      const names = uniqueNames(entries.map((entry) => entry.name));
      const zip = createZip(
        entries.map((entry, index) => ({ ...entry, name: names[index] ?? entry.name })),
      );
      saveBytes(zip, filename, 'application/zip');
      store.update((s) =>
        setPhase(s, {
          kind: 'done',
          filename,
          removed: sumReports(reports),
          sizes: sizes(ready, zip.length),
          locked: outputPassword(store.get()) !== undefined,
          restricted: keepsRestrictions(store.get()),
          signed: signedNames(ready),
        }),
      );
    }, 'Splitting didn’t work. Try again, or try fewer files at a time.');

  /** Draw the chosen pages with pdf.js and save them: one as an image file, more in a ZIP. */
  const saveImages = async (filename: string) =>
    save(async (signal) => {
      const { imageFormat: format, imageDpi: dpi } = store.get();
      const images = pageImages(store.get());
      const entries: { name: string; data: Uint8Array }[] = [];
      let done = 0;
      for (const item of new Set(images.map((image) => image.item))) {
        const id = `${item.id}:images`;
        await renderer.open(id, await readBytes(pdfBlob(item)), item.password);
        try {
          for (const image of images.filter((candidate) => candidate.item === item)) {
            signal.throwIfAborted();
            store.update((s) => setProgress(s, { stage: 'reading', done, total: images.length }));
            const rotation = item.rotations?.[image.page] ?? 0;
            const data = await renderer.saveImage(id, image.page, { dpi, format, rotation });
            entries.push({ name: pageImageName(image, format), data });
            done += 1;
          }
        } finally {
          renderer.release(id);
        }
      }
      signal.throwIfAborted();
      const [only] = entries;
      if (entries.length === 1 && only) {
        saveBytes(only.data as Uint8Array<ArrayBuffer>, filename, `image/${format}`);
      } else {
        store.update((s) =>
          setProgress(s, { stage: 'saving', done: images.length, total: images.length }),
        );
        const names = uniqueNames(entries.map((entry) => entry.name));
        const zip = createZip(
          entries.map((entry, index) => ({ ...entry, name: names[index] ?? entry.name })),
        );
        saveBytes(zip, filename, 'application/zip');
      }
      store.update((s) => setPhase(s, { kind: 'done', filename }));
    }, 'Couldn’t save the pages as images. Try again, or try a lower resolution.');

  /** "Compare": runs comparisons as files and pages change; loaded when the mode is chosen. */
  let comparer: Promise<{ sync(): void }> | undefined;
  const syncComparer = (state: MergeState) => {
    if (state.output !== 'compare') return;
    comparer ??= import('./comparer').then((module) => module.createComparer(renderer, store));
    void comparer.then((running) => running.sync());
  };

  const saveReport = (filename: string) =>
    save(async (signal) => {
      const { comparisonReport } = await import('./comparer');
      const bytes = await comparisonReport(renderer, merger, store, filename, signal);
      saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
      store.update((s) => setPhase(s, { kind: 'done', filename }));
    }, 'Couldn’t save the report. Try again, or compare fewer files at a time.');

  const saveText = (ready: readonly ReadyItem[], filename: string) =>
    save(async (signal) => {
      const { textFile } = await import('./text-file');
      const { text, note } = await textFile(ready, renderer, sourceBytes, store, signal);
      saveBytes(new TextEncoder().encode(text), filename, 'text/plain;charset=utf-8');
      store.update((s) => setPhase(s, { kind: 'done', filename, note }));
    }, 'Couldn’t read the text. Try again, or try fewer files at a time.');

  const merge = async (rawName: string, rawTitle: string, rawAuthor: string) => {
    const state = store.get();
    if (!canMerge(state)) return;
    const ready = readyItems(state);
    const author = rawAuthor.trim() || undefined;
    if (state.output === 'text') {
      await saveText(ready, toFilename(rawName.trim() || defaultName(state), 'txt', 'text'));
      return;
    }
    if (state.output === 'compare') {
      await saveReport(toFilename(rawName.trim() || defaultName(state), 'pdf', 'comparison'));
      return;
    }
    if (state.output === 'images') {
      const extension = outputExtension(state);
      const fallback = extension === 'zip' ? 'images' : 'page';
      await saveImages(toFilename(rawName.trim() || defaultName(state), extension, fallback));
      return;
    }
    if (state.output === 'split') {
      const name = toFilename(rawName.trim() || defaultName(state), 'zip', 'split');
      await split(ready, name, { title: rawTitle.trim() || undefined, author });
      return;
    }
    const filename = toFilename(rawName.trim() || defaultName(state), 'pdf', 'merged');
    await save(
      async (signal) => {
        const title = rawTitle.trim() || filename.replace(/\.pdf$/i, '');
        await merger.run(
          'mergeStart',
          {
            options: {
              title,
              author,
              pageSize: state.pageSize ?? undefined,
              pageNumbers: state.pageNumbers ?? undefined,
              watermark: outputWatermark(state),
              margins: outputMargins(state),
              flatten: state.flatten,
              compress: compression(),
              password: outputPassword(state),
              removeRestrictions: state.removeRestrictions,
            },
          },
          { signal },
        );
        // One file at a time: its bytes go to the worker and are freed there once its pages are
        // copied, so neither side ever holds every file at once.
        for (const [done, item] of ready.entries()) {
          store.update((s) => setProgress(s, { stage: 'reading', done, total: ready.length }));
          const pages = itemPages(item);
          const { bytes, password } = await sourceBytes(item, signal);
          const source = {
            name: item.file.name,
            bytes,
            password,
            // canMerge guarantees a valid selection. The worker uses zero-based indices, so a
            // blank page (0) becomes -1, which is what the worker reads as blank.
            pages:
              item.pages.mode === 'all' || !pages.ok
                ? undefined
                : pages.pages.map((page) => page - 1),
            rotations: zeroBasedRotations(item),
            stamp: await stampSource(item),
          };
          await merger.run('mergeAdd', source, { signal });
        }
        store.update((s) =>
          setProgress(s, { stage: 'saving', done: ready.length, total: ready.length }),
        );
        const { bytes, report } = await merger.run('mergeFinish', {}, { signal });
        saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
        const password = outputPassword(state);
        store.update((s) =>
          setPhase(s, {
            kind: 'done',
            filename,
            removed: report,
            sizes: sizes(ready, bytes.length),
            locked: password !== undefined,
            restricted: keepsRestrictions(state),
            signed: signedNames(ready),
          }),
        );
        // The download holds its own copy, so these bytes can go to the worker to be read back.
        pdf
          .run('report', { name: filename, bytes, password })
          .then((summary) => store.update((s) => setReport(s, filename, summary)))
          // Without a report the done message stands on its own.
          .catch(() => undefined);
      },
      ready.length === 1
        ? 'Couldn’t make the new PDF. Try again, or try a different page selection.'
        : 'Merging didn’t work. Try again, or remove files one by one to find the troublemaker.',
    );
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
    onDuplicate(id) {
      const copyId = createId();
      store.update((s) => duplicateItem(s, id, copyId));
      const copy = store.get().items.find((candidate) => candidate.id === copyId);
      if (copy) thumbnails = thumbnails.then(() => thumbnail(copy));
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
      if (item?.status === 'checking') enqueue(item);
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
    onMerge: (name, title, author) => void merge(name, title, author),
    onCancel: () => mergeRun?.abort(),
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
      pdf.terminate();
      merger.terminate();
      renderer.terminate();
      recognizer.terminate();
    },
  };
}
