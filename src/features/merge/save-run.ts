/** One save at a time, with cancel and the shared done, canceled and failed endings. */
import type { PageRenderer } from '@lib/pdf-render';
import type { PdfWorkerClient } from '@lib/pdf-worker';
import { errorMessage, type Store } from '@shared';
import type { SourceBytes } from './source-bytes';
import { setPhase, type MergeState } from './state';

/** What every kind of save works with. */
export interface SaveServices {
  readonly store: Store<MergeState>;
  /** Reads files and saved results; kept apart from `merger`, which a cancel restarts. */
  readonly inspector: PdfWorkerClient;
  readonly merger: PdfWorkerClient;
  readonly renderer: PageRenderer;
  readonly sourceBytes: SourceBytes;
}

export interface SaveRunner {
  /**
   * Run `work` as the current save. A cancel ends it as canceled; any other error as failed,
   * with the error's message or `failure`.
   */
  run(work: (signal: AbortSignal) => Promise<void>, failure: string): Promise<void>;
  /** Stop the save that is running, if any. */
  cancel(): void;
}

export function createSaveRunner(store: Store<MergeState>): SaveRunner {
  let current: AbortController | undefined;
  return {
    async run(work, failure) {
      store.update((s) => setPhase(s, { kind: 'merging' }));
      const run = new AbortController();
      current = run;
      try {
        await work(run.signal);
      } catch (error) {
        if (run.signal.aborted) {
          store.update((s) => setPhase(s, { kind: 'canceled' }));
          return;
        }
        store.update((s) => setPhase(s, { kind: 'failed', message: errorMessage(error, failure) }));
      } finally {
        if (current === run) current = undefined;
      }
    },
    cancel: () => current?.abort(),
  };
}
