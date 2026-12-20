/** Saving the chosen pages as images: drawn with pdf.js, one image file, or more in a ZIP. */
import { createZip, readBytes, saveBytes } from '@lib/files';
import type { SaveServices } from './save-run';
import { pageImageName, pageImages, pdfBlob, setPhase, setProgress } from './state';

export async function saveImages(
  { store, renderer }: SaveServices,
  filename: string,
  signal: AbortSignal,
): Promise<void> {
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
    saveBytes(createZip(entries), filename, 'application/zip');
  }
  store.update((s) => setPhase(s, { kind: 'done', filename }));
}
