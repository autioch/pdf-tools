/**
 * "Compare": runs each file's comparison with the first and draws the report. Loaded when the
 * mode is first chosen.
 */
import { readBytes } from '@lib/files';
import type { PageRenderer } from '@lib/pdf-render';
import type { PageImage } from '@lib/pdf';
import type { PdfWorkerClient } from '@lib/pdf-worker';
import type { Store } from '@shared';
import { pairPages, type PageDifference } from './compare';
import {
  comparePlan,
  currentComparisons,
  pdfBlob,
  setComparison,
  setProgress,
  type ComparePair,
  type MergeState,
  type ReadyItem,
} from './state';

/** Enough to tell a changed word, and quick: a page is drawn twice for every pair. */
const COMPARE_DPI = 72;
/** Pages in the report: readable on screen, a fraction of a full-resolution drawing. */
const REPORT_DPI = 100;

const documentId = (item: ReadyItem) => `${item.id}:compare`;

/** Open both files in the renderer for `work`, and close them after. */
async function withDocuments<T>(
  renderer: PageRenderer,
  items: readonly ReadyItem[],
  work: () => Promise<T>,
): Promise<T> {
  try {
    for (const item of items) {
      await renderer.open(documentId(item), await readBytes(pdfBlob(item)), item.password);
    }
    return await work();
  } finally {
    for (const item of items) renderer.release(documentId(item));
  }
}

/** Runs one comparison at a time, for the files that have none for their current pages. */
export function createComparer(renderer: PageRenderer, store: Store<MergeState>) {
  let running = false;

  /** Still the comparison the visitor wants: same mode, same pages. */
  const wanted = (pair: ComparePair) => {
    const state = store.get();
    return (
      state.output === 'compare' &&
      comparePlan(state)?.pairs.some((candidate) => candidate.key === pair.key) === true
    );
  };

  const compare = async (first: ReadyItem, pair: ComparePair) => {
    const { item, key } = pair;
    const pages = pairPages(pair.firstPages, pair.pages);
    const differences: PageDifference[] = [];
    const update = (done: number) =>
      store.update((s) =>
        setComparison(s, item.id, { key, status: 'running', done, total: pages.length }),
      );
    update(0);
    try {
      await withDocuments(renderer, [first, item], async () => {
        for (const [done, { first: a, other: b }] of pages.entries()) {
          if (!wanted(pair)) return;
          update(done);
          if (a === null || b === null) {
            differences.push({ first: a, other: b, text: true, looks: true });
            continue;
          }
          const left = { id: documentId(first), page: a };
          const right = { id: documentId(item), page: b };
          const text =
            (await renderer.pageText(left.id, a)) !== (await renderer.pageText(right.id, b));
          const changed = await renderer.difference(left, right, COMPARE_DPI);
          const looks = changed === null || changed > 0;
          if (text || looks) differences.push({ first: a, other: b, text, looks });
        }
        if (wanted(pair)) {
          store.update((s) => setComparison(s, item.id, { key, status: 'done', differences }));
        }
      });
    } catch {
      store.update((s) => setComparison(s, item.id, { key, status: 'failed' }));
    }
  };

  const next = async () => {
    if (running) return;
    running = true;
    try {
      for (;;) {
        const state = store.get();
        const plan = state.output === 'compare' ? comparePlan(state) : null;
        const comparisons = currentComparisons(state);
        // One left "running" was stopped midway, when the mode or the pages changed.
        const pair = plan?.pairs.find(({ item }) => {
          const comparison = comparisons.get(item.id);
          return comparison === null || comparison?.status === 'running';
        });
        if (!plan || !pair) return;
        await compare(plan.first, pair);
      }
    } finally {
      running = false;
    }
  };

  return {
    /** Start comparing whatever isn't compared yet. Safe to call on every change. */
    sync: () => void next(),
  };
}

/** "page 3" / "no page here", as a report label says it. */
const what = (difference: PageDifference): string => {
  if (difference.first === null) return 'not in the first file';
  if (difference.text && difference.looks) return 'text and looks differ';
  return difference.text ? 'text differs, looks the same' : 'looks different, same text';
};

/**
 * The report: for every page that differs, the first file's page next to the other file's, with
 * the changes marked red. Resolves to the PDF's bytes.
 */
export async function comparisonReport(
  renderer: PageRenderer,
  pdf: PdfWorkerClient,
  store: Store<MergeState>,
  name: string,
  signal: AbortSignal,
): Promise<Uint8Array> {
  const state = store.get();
  const plan = comparePlan(state);
  if (!plan) throw new Error('Nothing to compare.');
  const comparisons = currentComparisons(state);
  const { first } = plan;
  const work = plan.pairs.flatMap(({ item }) => {
    const comparison = comparisons.get(item.id);
    return comparison?.status === 'done'
      ? comparison.differences.map((difference) => ({ item, difference }))
      : [];
  });
  const images: PageImage[] = [];
  for (const item of new Set(work.map((entry) => entry.item))) {
    await withDocuments(renderer, [first, item], async () => {
      for (const { difference } of work.filter((entry) => entry.item === item)) {
        signal.throwIfAborted();
        store.update((s) =>
          setProgress(s, { stage: 'reading', done: images.length, total: work.length }),
        );
        const { first: a, other: b } = difference;
        const left = {
          page: a === null ? undefined : { id: documentId(first), page: a },
          label: a === null ? `Not in “${first.file.name}”` : `“${first.file.name}”, page ${a}`,
        };
        const right = {
          page: b === null ? undefined : { id: documentId(item), page: b },
          label:
            b === null
              ? `Not in “${item.file.name}”`
              : `“${item.file.name}”, page ${b}: ${what(difference)}`,
        };
        const bytes = await renderer.comparison(left, right, REPORT_DPI);
        images.push({ bytes, kind: 'jpeg' as const, dpi: REPORT_DPI });
      }
    });
  }
  store.update((s) => setProgress(s, { stage: 'saving', done: work.length, total: work.length }));
  return pdf.run('image', { name, images, fit: 'image' }, { signal });
}
