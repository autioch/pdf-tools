/** "Text (.txt)": the chosen pages' text as one plain-text file. Loaded when it's first saved. */
import type { PageRenderer } from '@lib/pdf-render';
import { formatPageRanges, type Store } from '@shared';
import { filePages, setProgress, type MergeState, type ReadyItem } from './state';

/** Pages (1-based) of a file with no text, and whether text recognition was on for it. */
interface TextlessPages {
  readonly name: string;
  readonly pages: readonly number[];
  readonly ocr: boolean;
}

/** An item's PDF to read, with its text layer added first when text recognition is on. */
type ReadSource = (
  item: ReadyItem,
  signal: AbortSignal,
) => Promise<{ bytes: Uint8Array; password: string | undefined }>;

/**
 * Pages a text file got no text from, by file, with what to do: turn on text recognition, or
 * nothing more when it was on. Null when every page had text.
 */
function describeTextless(files: readonly TextlessPages[]): string | null {
  const notes = files.map(({ name, pages, ocr }) => {
    const one = pages.length === 1;
    const where = `${one ? 'page' : 'pages'} ${formatPageRanges(pages)} of “${name}”`;
    return ocr
      ? `No text was found on ${where}.`
      : `${where[0]?.toUpperCase() ?? ''}${where.slice(1)} ${one ? 'has' : 'have'} no text. Turn on “Make the text searchable” to read the text in ${one ? 'its picture' : 'their pictures'}.`;
  });
  return notes.length ? notes.join(' ') : null;
}

/**
 * The text of every chosen page, in order: each page ends with a line break, and a form feed
 * separates pages, as text tools expect. `note` says which pages had no text, if any.
 */
export async function textFile(
  items: readonly ReadyItem[],
  renderer: PageRenderer,
  read: ReadSource,
  store: Store<MergeState>,
  signal: AbortSignal,
): Promise<{ text: string; note: string | null }> {
  const pages: string[] = [];
  const textless: TextlessPages[] = [];
  const progress = (done: number) =>
    store.update((s) => setProgress(s, { stage: 'reading', done, total: items.length }));
  for (const [done, item] of items.entries()) {
    progress(done);
    const { bytes, password } = await read(item, signal);
    progress(done);
    const id = `${item.id}:text`;
    await renderer.open(id, bytes, password);
    try {
      const empty: number[] = [];
      for (const page of filePages(item)) {
        signal.throwIfAborted();
        const text = await renderer.layoutText(id, page, item.rotations?.[page] ?? 0);
        if (text === '') empty.push(page);
        pages.push(`${text}\n`);
      }
      if (empty.length) textless.push({ name: item.file.name, pages: empty, ocr: !!item.ocr });
    } finally {
      renderer.release(id);
    }
  }
  return { text: pages.join('\f'), note: describeTextless(textless) };
}
