/** The tool's status line and save label, worked out from the state alone. */
import { formatBytes, pluralize } from '@shared';
import { describeRemoved, describeSigned } from './describe';
import { estimateText } from './estimate';
import {
  estimateSize,
  firstInvalidPages,
  firstInvalidParts,
  firstInvalidStamp,
  firstLocked,
  hasErrors,
  isChecking,
  isHeavy,
  itemPages,
  itemParts,
  savesPdf,
  marginsProblem,
  outputExtension,
  readyItems,
  totalPages,
  totalParts,
  type MergeItem,
  type MergeState,
  type OutputMode,
  type ReadyItem,
  type Removed,
} from './state';

/** The save button's label, by kind of result. */
export const saveLabel = (state: MergeState): string => {
  const ready = readyItems(state).length;
  if (state.output === 'split') return 'Save ZIP';
  if (state.output === 'text') return 'Save text';
  if (state.output === 'images')
    return outputExtension(state) === 'zip' ? 'Save images' : 'Save image';
  return ready === 1 ? 'Save PDF' : 'Merge PDFs';
};

/** The line under the save button: what's happening, what's wrong, or what's next. */
export const statusText = (state: MergeState): string => {
  const ready = readyItems(state).length;
  switch (state.phase.kind) {
    case 'merging': {
      const { progress } = state.phase;
      if (progress?.stage === 'ocr-setup') {
        return 'Getting the text reader ready (up to 4 MB the first time)…';
      }
      if (progress?.stage === 'ocr') {
        return `Reading the text of “${progress.name}”, page ${progress.done + 1} of ${progress.total}…`;
      }
      if (state.output === 'text') {
        return `Reading the text of file ${(progress?.done ?? 0) + 1} of ${progress?.total ?? 1}…`;
      }
      if (state.output === 'images') {
        if (progress?.stage === 'saving') return 'Packing the ZIP…';
        if (progress && progress.total > 1) {
          return `Saving page ${progress.done + 1} of ${progress.total} as an image…`;
        }
        return 'Saving the page as an image…';
      }
      if (state.output === 'split') {
        if (progress?.stage === 'saving') return 'Packing the ZIP…';
        if (progress && progress.total > 1) {
          return `Splitting file ${progress.done + 1} of ${progress.total}…`;
        }
        return 'Splitting… This happens on your device, so big files may take a moment.';
      }
      if (progress?.stage === 'saving') {
        return state.shrink ? 'Shrinking images and saving the new PDF…' : 'Saving the new PDF…';
      }
      if (progress && progress.total > 1) {
        return `Merging file ${progress.done + 1} of ${progress.total}…`;
      }
      return ready === 1
        ? 'Making your PDF… This happens on your device, so big files may take a moment.'
        : `Merging ${pluralize(ready, 'file')}… This happens on your device, so big files may take a moment.`;
    }
    case 'canceled':
      return ready === 1 || state.output !== 'merge'
        ? 'Stopped. Nothing was saved.'
        : 'Merging stopped. Nothing was saved.';
    case 'done': {
      const removed = state.phase.removed ? describeRemoved(state.phase.removed) : null;
      const { sizes } = state.phase;
      const size = sizes
        ? ` (${formatBytes(sizes.after)}${sizes.after < sizes.before ? `, down from ${formatBytes(sizes.before)}` : ''})`
        : '';
      const locked = state.phase.locked
        ? state.output === 'split'
          ? 'Each PDF in it opens with your password.'
          : 'It opens with your password.'
        : null;
      const restricted = state.phase.restricted
        ? 'It keeps the limits on printing, copying or editing that the original had.'
        : null;
      return [
        `Done! ${state.phase.filename} is in your downloads${size}.`,
        locked,
        restricted,
        removed,
        describeSigned(state.phase.signed ?? []),
        state.phase.note,
      ]
        .filter(Boolean)
        .join(' ');
    }
    case 'failed':
      return state.phase.message;
    case 'idle': {
      if (state.items.length === 0) return 'Add files first.';
      if (isChecking(state)) return 'Checking files…';
      const invalid = firstInvalidPages(state);
      if (invalid) return `Check the pages for “${invalid.file.name}”.`;
      const unsplit = firstInvalidParts(state);
      if (unsplit) return `Check how to split “${unsplit.file.name}”.`;
      const unstamped = firstInvalidStamp(state);
      if (unstamped) {
        return `Check which page gets the signature or stamp in “${unstamped.file.name}”.`;
      }
      if (marginsProblem(state)) return 'Check the margin width.';
      const locked = firstLocked(state);
      if (locked) return `“${locked.file.name}” needs its password, or it will be skipped.`;
      if (isHeavy(state)) {
        return 'That’s a lot of data. Your browser may slow down or run out of memory.';
      }
      if (hasErrors(state)) return 'Files with errors will be skipped.';
      if (state.output !== 'merge') return '';
      if (ready === 1) return 'Add more files to merge them into one.';
      return '';
    }
  }
};

/** What was chosen in a file's details, so it shows while they're closed. */
function choices(item: ReadyItem, output: OutputMode): (string | null)[] {
  const pages = itemPages(item);
  const kept = pages.ok ? pluralize(pages.pages.length, 'page') : null;
  return [
    item.pages.mode === 'all' ? null : kept ? `keeping ${kept}` : 'pages to check',
    Object.values(item.rotations ?? {}).some(Boolean) ? 'turned' : null,
    item.converted && item.fit === 'image' ? 'page fits the image' : null,
    item.ocr && output !== 'images' ? 'text recognition' : null,
    item.stamp && savesPdf({ output }) ? 'signature or stamp' : null,
    output === 'split' ? splitText(item) : null,
  ];
}

/** How a file is cut when saving separate PDFs, or that the way to cut it needs checking. */
function splitText(item: ReadyItem): string {
  const parts = itemParts(item);
  return parts.ok ? `split into ${parts.parts.length}` : 'split to check';
}

/** A file's line under its name: pages, size and what was chosen, or what stops the file. */
export function lineText(item: MergeItem, output: OutputMode = 'merge'): string {
  // Kept on one line in a narrow line: “1.4 KB”, never “1.4” and “KB” apart.
  const size = formatBytes(item.file.size).replace(' ', '\u00a0');
  switch (item.status) {
    case 'ready':
      return [
        pluralize(item.info.pageCount, 'page'),
        size,
        item.password === undefined ? null : 'opened with your password',
        ...choices(item, output),
      ]
        .filter(Boolean)
        .join(' · ');
    case 'error':
      return item.error;
    case 'locked':
      return item.error ?? 'Needs its password to open.';
    case 'checking':
      return item.password === undefined ? `Reading… · ${size}` : 'Opening…';
  }
}

/**
 * The line above the list: how many files and pages, about how big a PDF result is (drawn images
 * and text are too unlike a PDF to guess), and how many PDFs splitting makes.
 */
export function filesSummary(state: MergeState): string {
  return [
    pluralize(readyItems(state).length, 'file'),
    pluralize(totalPages(state), 'page'),
    savesPdf(state) ? estimateText(estimateSize(state)) : null,
    state.output === 'split' ? pluralize(totalParts(state), 'new PDF') : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What the offer to undo says: the file removed, or how many. */
export function undoText(removed: Removed | null): string | null {
  if (!removed) return null;
  const [only] = removed.items;
  return removed.items.length === 1 && only
    ? `Removed “${only.file.name}”.`
    : `Removed ${pluralize(removed.items.length, 'file')}.`;
}
