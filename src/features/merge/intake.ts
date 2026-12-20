/** Files as they are added: checked one at a time, then a thumbnail and a blank-page check. */
import {
  fileKind,
  ImageDecodeError,
  officeKind,
  prepareImage,
  readBytes,
  type FileKind,
} from '@lib/files';
import type { PageRenderer } from '@lib/pdf-render';
import { PdfWorkerError, type PdfWorkerClient } from '@lib/pdf-worker';
import { errorMessage, type Store } from '@shared';
import { officeAdvice } from './office';
import {
  isTooBig,
  pdfBlob,
  setBlankPages,
  setItemStatus,
  type MergeItem,
  type MergeState,
} from './state';

/** Longer files aren't checked for blank pages: drawing every page would take too long. */
const BLANK_CHECK_PAGES = 200;

/** Device pixels: the thumbnail is shown 64 CSS pixels wide, sharp on 2× screens. */
const THUMBNAIL_WIDTH = 128;

const undecodable = (kind: FileKind): string => {
  if (kind === 'heic') return 'This browser can’t read HEIC images. Convert them to JPEG first.';
  if (kind === 'webp') return 'This browser can’t read WebP images. Convert them to JPEG first.';
  if (kind === 'avif') return 'This browser can’t read AVIF images. Convert them to JPEG first.';
  return 'Couldn’t read this image.';
};

interface IntakeServices {
  readonly store: Store<MergeState>;
  readonly inspector: PdfWorkerClient;
  readonly renderer: PageRenderer;
  /** Show an item's first page, or that it has none to show (null). */
  readonly showThumbnail: (id: string, image: ImageBitmap | null) => void;
}

export interface Intake {
  /** Check an item that is waiting (new, unlocked or with a new image fit), after the others. */
  check(item: MergeItem): void;
  /** Draw an item's thumbnail, after the thumbnails already queued. */
  thumbnail(item: MergeItem): void;
}

export function createIntake({
  store,
  inspector,
  renderer,
  showThumbnail,
}: IntakeServices): Intake {
  let checks = Promise.resolve();
  let thumbnails = Promise.resolve();
  let blankChecks = Promise.resolve();

  const setStatus = (id: string, status: Parameters<typeof setItemStatus>[2]) =>
    store.update((s) => setItemStatus(s, id, status));

  /** Turn an image into a PDF (a page for each page of a TIFF), kept in memory as a Blob. */
  const convertImage = async (item: MergeItem, kind: Exclude<FileKind, 'pdf' | 'unknown'>) => {
    const name = item.file.name;
    const fit = item.fit ?? 'a4';
    // Browsers can't decode TIFF, so the worker does it, with a decoder it loads on first use.
    const bytes =
      kind === 'tiff'
        ? await inspector.run('tiff', { name, bytes: await readBytes(item.file), fit })
        : await inspector.run('image', {
            name,
            images: [await prepareImage(item.file, kind)],
            fit,
          });
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
  };

  const drawThumbnail = async (queued: MergeItem) => {
    const item = store.get().items.find((candidate) => candidate.id === queued.id);
    if (!item) return;
    try {
      await renderer.open(item.id, await readBytes(pdfBlob(item)), item.password);
      showThumbnail(item.id, await renderer.render(item.id, 1, THUMBNAIL_WIDTH));
    } catch {
      showThumbnail(item.id, null);
    } finally {
      renderer.release(item.id);
    }
  };

  const findBlank = async (checked: MergeItem) => {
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

  const thumbnail = (item: MergeItem) => {
    thumbnails = thumbnails.then(() => drawThumbnail(item));
  };

  const run = async (item: MergeItem) => {
    try {
      if (isTooBig(item.file)) {
        const error = `“${item.file.name}” is too big to handle in a browser (over 1 GB).`;
        setStatus(item.id, { status: 'error', error });
        return;
      }
      const kind = await fileKind(item.file);
      if (kind === 'unknown') {
        const office = await officeKind(item.file);
        const error = office ? officeAdvice(office) : 'This doesn’t look like a PDF or an image.';
        setStatus(item.id, { status: 'error', error });
        return;
      }
      const converted = kind === 'pdf' ? undefined : await convertImage(item, kind);
      const bytes = await readBytes(converted ?? item.file);
      const { password } = item;
      const info = await inspector.run('inspect', { name: item.file.name, bytes, password });
      setStatus(item.id, { status: 'ready', info, converted });
      // Thumbnails queue separately, so drawing them never holds up checking the next file.
      thumbnail(item);
      // After the thumbnails queued so far: they're what the visitor sees first.
      if (!converted && info.pageCount > 1 && info.pageCount <= BLANK_CHECK_PAGES) {
        const after = thumbnails;
        blankChecks = blankChecks.then(() => after).then(() => findBlank(item));
      }
    } catch (error) {
      if (error instanceof ImageDecodeError) {
        setStatus(item.id, { status: 'error', error: undecodable(error.kind) });
        return;
      }
      if (error instanceof PdfWorkerError && error.code === 'encrypted') {
        setStatus(item.id, { status: 'locked', error: null });
        return;
      }
      if (error instanceof PdfWorkerError && error.code === 'wrong-password') {
        setStatus(item.id, { status: 'locked', error: error.message });
        return;
      }
      setStatus(item.id, {
        status: 'error',
        error: errorMessage(error, 'Couldn’t read this file.'),
      });
    }
  };

  return {
    check(item) {
      // Keep the queue alive even if one check fails unexpectedly.
      checks = checks.then(() => run(item)).catch((error: unknown) => console.error(error));
    },
    thumbnail,
  };
}
