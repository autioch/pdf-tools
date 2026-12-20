/** "Save": picks the saver for the chosen result and runs it as the current save. */
import { saveBytes } from '@lib/files';
import { outputFilename } from './output';
import { saveImages } from './save-images';
import { saveParts, savePdf } from './save-pdf';
import { createSaveRunner, type SaveServices } from './save-run';
import { canMerge, readyItems, setPhase } from './state';

export interface Saver {
  /** Save the result under the typed name, title and author (each may be blank). */
  save(name: string, title: string, author: string): Promise<void>;
  /** Stop the save that is running, if any. */
  cancel(): void;
}

export function createSaver(services: SaveServices): Saver {
  const { store, renderer, merger, sourceBytes } = services;
  const runner = createSaveRunner(store);
  return {
    async save(name, title, author) {
      const state = store.get();
      if (!canMerge(state)) return;
      const ready = readyItems(state);
      const filename = outputFilename(state, name);
      const meta = { title: title.trim() || undefined, author: author.trim() || undefined };
      switch (state.output) {
        case 'text':
          return runner.run(async (signal) => {
            const { textFile } = await import('./text-file');
            const { text, note } = await textFile(ready, renderer, sourceBytes, store, signal);
            saveBytes(new TextEncoder().encode(text), filename, 'text/plain;charset=utf-8');
            store.update((s) => setPhase(s, { kind: 'done', filename, note }));
          }, 'Couldn’t read the text. Try again, or try fewer files at a time.');
        case 'compare':
          return runner.run(async (signal) => {
            const { comparisonReport } = await import('./comparer');
            const bytes = await comparisonReport(renderer, merger, store, filename, signal);
            saveBytes(bytes as Uint8Array<ArrayBuffer>, filename, 'application/pdf');
            store.update((s) => setPhase(s, { kind: 'done', filename }));
          }, 'Couldn’t save the report. Try again, or compare fewer files at a time.');
        case 'images':
          return runner.run(
            (signal) => saveImages(services, filename, signal),
            'Couldn’t save the pages as images. Try again, or try a lower resolution.',
          );
        case 'split':
          return runner.run(
            (signal) => saveParts(services, ready, filename, meta, signal),
            'Splitting didn’t work. Try again, or try fewer files at a time.',
          );
        case 'merge':
          return runner.run(
            (signal) => savePdf(services, ready, filename, meta, signal),
            ready.length === 1
              ? 'Couldn’t make the new PDF. Try again, or try a different page selection.'
              : 'Merging didn’t work. Try again, or remove files one by one to find the troublemaker.',
          );
      }
    },
    cancel: runner.cancel,
  };
}
