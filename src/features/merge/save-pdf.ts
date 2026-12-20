/** Saving as one PDF ("Merge") or as a ZIP of parts ("Split"), in the PDF worker. */
import { createZip, saveBytes } from '@lib/files';
import type { SanitizeReport } from '@lib/pdf';
import { finishSettings, zeroBasedRotations } from './output';
import type { SaveServices } from './save-run';
import type { SourceBytes } from './source-bytes';
import { partFilename, sumReports } from './split';
import {
  itemPages,
  itemParts,
  keepsRestrictions,
  outputPassword,
  setPhase,
  setProgress,
  setReport,
  signedNames,
  type MergeState,
  type ReadyItem,
} from './state';

/** Title and author typed for the result; undefined = default title, no author. */
export interface Metadata {
  readonly title: string | undefined;
  readonly author: string | undefined;
}

/** An item as the PDF worker takes it: its bytes (read, if asked), turns and stamp. */
async function workerSource(item: ReadyItem, sourceBytes: SourceBytes, signal: AbortSignal) {
  const { bytes, password } = await sourceBytes(item, signal);
  signal.throwIfAborted();
  return {
    name: item.file.name,
    bytes,
    password,
    rotations: zeroBasedRotations(item),
    stamp: item.stamp ? await (await import('./stamp-image')).stampSource(item) : undefined,
  };
}

/** The done phase after saving `size` bytes of PDF (or a ZIP of them) made from `ready`. */
const done = (
  state: MergeState,
  ready: readonly ReadyItem[],
  filename: string,
  removed: SanitizeReport,
  size: number,
) =>
  setPhase(state, {
    kind: 'done',
    filename,
    removed,
    // Input and output sizes, when the visitor asked for a smaller file.
    sizes: state.shrink
      ? { before: ready.reduce((sum, item) => sum + item.file.size, 0), after: size }
      : undefined,
    locked: outputPassword(state) !== undefined,
    restricted: keepsRestrictions(state),
    signed: signedNames(ready),
  });

/** Merge the ready items into one PDF, one file at a time, and save it. */
export async function savePdf(
  { store, inspector, merger, sourceBytes }: SaveServices,
  ready: readonly ReadyItem[],
  filename: string,
  meta: Metadata,
  signal: AbortSignal,
): Promise<void> {
  const state = store.get();
  const settings = finishSettings(state);
  const title = meta.title ?? filename.replace(/\.pdf$/i, '');
  await merger.run(
    'mergeStart',
    { options: { ...settings, title, author: meta.author } },
    { signal },
  );
  // One file at a time: its bytes go to the worker and are freed there once its pages are
  // copied, so neither side ever holds every file at once.
  for (const [index, item] of ready.entries()) {
    store.update((s) => setProgress(s, { stage: 'reading', done: index, total: ready.length }));
    const pages = itemPages(item);
    const source = await workerSource(item, sourceBytes, signal);
    // canMerge guarantees a valid selection. The worker uses zero-based indices, so a blank
    // page (0) becomes -1, which is what the worker reads as blank.
    const selected =
      item.pages.mode === 'all' || !pages.ok ? undefined : pages.pages.map((page) => page - 1);
    await merger.run('mergeAdd', { ...source, pages: selected }, { signal });
  }
  store.update((s) => setProgress(s, { stage: 'saving', done: ready.length, total: ready.length }));
  const { bytes, report } = await merger.run('mergeFinish', {}, { signal });
  saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
  store.update((s) => done(s, ready, filename, report, bytes.length));
  // The download holds its own copy, so these bytes can go to the worker to be read back.
  inspector
    .run('report', { name: filename, bytes, password: settings.password })
    .then((summary) => store.update((s) => setReport(s, filename, summary)))
    // Without a report the done message stands on its own.
    .catch(() => undefined);
}

/** Cut each ready item into its parts and save them all in one ZIP. */
export async function saveParts(
  { store, merger, sourceBytes }: SaveServices,
  ready: readonly ReadyItem[],
  filename: string,
  meta: Metadata,
  signal: AbortSignal,
): Promise<void> {
  const settings = finishSettings(store.get());
  const entries: { name: string; data: Uint8Array }[] = [];
  const reports: SanitizeReport[] = [];
  for (const [index, item] of ready.entries()) {
    store.update((s) => setProgress(s, { stage: 'reading', done: index, total: ready.length }));
    const parts = itemParts(item);
    // canMerge guarantees valid parts.
    if (!parts.ok) continue;
    const source = await workerSource(item, sourceBytes, signal);
    store.update((s) => setProgress(s, { stage: 'reading', done: index, total: ready.length }));
    const result = await merger.run(
      'split',
      {
        ...settings,
        source,
        parts: parts.parts.map((part) => part.map((page) => page - 1)),
        title: meta.title,
        author: meta.author,
        // Parts of every file are numbered in one run, as they sit in the ZIP.
        firstPart: entries.length + 1,
      },
      { signal },
    );
    reports.push(result.report);
    result.files.forEach((data, index) => {
      const pages = parts.parts[index] ?? [];
      entries.push({ name: partFilename(item.file.name, pages, index), data });
    });
  }
  store.update((s) => setProgress(s, { stage: 'saving', done: ready.length, total: ready.length }));
  const zip = createZip(entries);
  saveBytes(zip, filename, 'application/zip');
  store.update((s) => done(s, ready, filename, sumReports(reports), zip.length));
}
