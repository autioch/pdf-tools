/** The "Split:" row of a file card: rendering and reading its fields. */
import { ref, slot } from '@lib/dom';
import { EVERY_PAGE, isSplitMode, type SplitSelection } from './split';
import { itemParts, type MergeItem } from './state';

const fields = (row: HTMLElement) => ({
  mode: ref(row, 'split-mode', HTMLSelectElement),
  every: ref(row, 'split-every', HTMLInputElement),
  ranges: ref(row, 'split-ranges', HTMLInputElement),
});

/** Point the fields at their hint, once per card. */
export function initSplitFields(row: HTMLElement, id: string): void {
  const hint = slot(row, 'split-hint');
  hint.id = `split-hint-${id}`;
  for (const field of Object.values(fields(row))) {
    field.setAttribute('aria-describedby', hint.id);
  }
}

/** The settings as the user has them now, or `null` if the mode isn't one we know. */
export function readSplitFields(row: HTMLElement): SplitSelection | null {
  const { mode, every, ranges } = fields(row);
  return isSplitMode(mode.value)
    ? { mode: mode.value, every: every.value, ranges: ranges.value }
    : null;
}

/** Show the row in split mode for files that are ready and whose pages are valid. */
export function syncSplitFields(
  row: HTMLElement,
  item: MergeItem,
  splitting: boolean,
  disabled: boolean,
): void {
  const box = slot(row, 'split');
  box.hidden = !splitting || item.status !== 'ready';
  if (box.hidden || item.status !== 'ready') return;

  const split = item.split ?? EVERY_PAGE;
  const { mode, every, ranges } = fields(row);
  // Only write values that differ, so the caret doesn't jump while the user types.
  if (mode.value !== split.mode) mode.value = split.mode;
  if (every.value !== split.every) every.value = split.every;
  if (ranges.value !== split.ranges) ranges.value = split.ranges;
  every.hidden = split.mode !== 'every';
  ranges.hidden = split.mode !== 'ranges';
  const name = item.file.name;
  mode.setAttribute('aria-label', `How to split ${name}`);
  every.setAttribute('aria-label', `Pages in each PDF: ${name}`);
  ranges.setAttribute('aria-label', `Pages for each PDF: ${name}`);
  for (const field of [mode, every, ranges]) field.disabled = disabled;

  const parts = itemParts(item);
  const hint = slot(row, 'split-hint');
  hint.textContent = parts.ok ? parts.hint : parts.message;
  hint.dataset['tone'] = parts.ok ? 'info' : parts.tone;
  const invalid = !parts.ok && parts.tone === 'error';
  every.setAttribute('aria-invalid', String(invalid && split.mode === 'every'));
  ranges.setAttribute('aria-invalid', String(invalid && split.mode === 'ranges'));
}
