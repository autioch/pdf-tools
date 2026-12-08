import { bindDropzone, bindSortable, cloneTemplate, delegate, ref, slot } from '@lib/dom';
import { formatBytes, pluralize } from '@shared';
import { createDateFormatter, describeFile, describeRemoved } from './describe';
import { renderDetails } from './file-card';
import { isPageMode, type PageSelection } from './pages';
import {
  canMerge,
  defaultName,
  firstInvalidPages,
  firstLocked,
  hasErrors,
  isChecking,
  isHeavy,
  itemPages,
  readyItems,
  totalPages,
  type MergeItem,
  type MergeState,
  type Phase,
} from './state';

export interface MergeViewHandlers {
  onAdd(files: File[]): void;
  onRemove(id: string): void;
  onMove(id: string, delta: number): void;
  onMoveTo(id: string, index: number): void;
  onPages(id: string, pages: PageSelection): void;
  onUnlock(id: string, password: string): void;
  onClear(): void;
  onMerge(filename: string): void;
  onCancel(): void;
}

export interface MergeView {
  render(state: MergeState): void;
  /** Draw a file's first-page thumbnail, or hide its placeholder when there is none. */
  showThumbnail(id: string, bitmap: ImageBitmap | null): void;
  destroy(): void;
}

type Action = 'up' | 'down' | 'remove';
const MOVES: Record<Action, number> = { up: -1, down: 1, remove: 0 };
const isAction = (value: string | undefined): value is Action =>
  value !== undefined && value in MOVES;

const ACTION_LABELS: Record<string, string> = {
  drag: 'Drag to reorder',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove',
};

/** A value that changes exactly when the card's details or headline need re-rendering. */
const renderKey = (item: MergeItem): unknown => {
  switch (item.status) {
    case 'ready':
      return item.info;
    case 'error':
      return `error:${item.error}`;
    case 'locked':
      return `locked:${item.error ?? ''}`;
    case 'checking':
      return 'checking';
  }
};

const metaText = (item: MergeItem, summary: string | undefined, size: string): string => {
  switch (item.status) {
    case 'ready':
      return summary ?? size;
    case 'error':
      return item.error;
    case 'locked':
      return item.error ?? 'Password-protected. Type the password to open it.';
    case 'checking':
      return `Checking… · ${size}`;
  }
};

const pageFields = (row: HTMLElement) => ({
  mode: ref(row, 'mode', HTMLSelectElement),
  ranges: ref(row, 'ranges', HTMLInputElement),
});

/** DOM rendering and event wiring for the merge tool. Holds no business state. */
export function createMergeView(root: HTMLElement, handlers: MergeViewHandlers): MergeView {
  const el = {
    dropzone: ref(root, 'dropzone', HTMLElement),
    input: ref(root, 'input', HTMLInputElement),
    panel: ref(root, 'panel', HTMLElement),
    summary: ref(root, 'summary', HTMLElement),
    clear: ref(root, 'clear', HTMLButtonElement),
    list: ref(root, 'list', HTMLOListElement),
    form: ref(root, 'form', HTMLFormElement),
    filename: ref(root, 'filename', HTMLInputElement),
    merge: ref(root, 'merge', HTMLButtonElement),
    status: ref(root, 'status', HTMLElement),
    progressRow: ref(root, 'progress-row', HTMLElement),
    progress: ref(root, 'progress', HTMLProgressElement),
    cancel: ref(root, 'cancel', HTMLButtonElement),
    announce: ref(root, 'announce', HTMLElement),
    template: ref(root, 'item-template', HTMLTemplateElement),
  };
  const rows = new Map<string, HTMLLIElement>();
  /** Statuses are immutable, so an unchanged value means the details are already up to date. */
  const rendered = new WeakMap<HTMLLIElement, unknown>();
  const formatDate = createDateFormatter();

  // --- Events --------------------------------------------------------------

  const onInputChange = () => {
    const files = Array.from(el.input.files ?? []);
    el.input.value = ''; // allow re-selecting the same file
    if (files.length > 0) handlers.onAdd(files);
  };
  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    handlers.onMerge(el.filename.value);
  };
  const onClear = () => handlers.onClear();
  const onCancel = () => handlers.onCancel();
  const moveTo = (id: string, index: number) => {
    const count = el.list.children.length;
    if (index < 0 || index >= count) return;
    handlers.onMoveTo(id, index);
    const name = rows.get(id)?.querySelector('[data-slot="name"]')?.textContent ?? 'File';
    el.announce.textContent = `Moved ${name} to position ${index + 1} of ${count}.`;
  };
  const onPagesEdit = (_event: Event, field: HTMLElement) => {
    const row = field.closest<HTMLElement>('[data-id]');
    const id = row?.dataset['id'];
    if (!row || !id) return;
    const { mode, ranges } = pageFields(row);
    if (isPageMode(mode.value)) handlers.onPages(id, { mode: mode.value, text: ranges.value });
  };

  el.input.addEventListener('change', onInputChange);
  el.form.addEventListener('submit', onSubmit);
  el.cancel.addEventListener('click', onCancel);
  el.clear.addEventListener('click', onClear);
  const cleanups = [
    bindDropzone(el.dropzone, { onFiles: handlers.onAdd }),
    delegate(el.list, 'click', 'button[data-action]', (_event, button) => {
      const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const action = button.dataset['action'];
      if (!id || !isAction(action)) return;
      if (action === 'remove') handlers.onRemove(id);
      else handlers.onMove(id, MOVES[action]);
    }),
    bindSortable(el.list, {
      handle: 'button[data-action="drag"]',
      onMove: (id, index) => moveTo(id, index),
    }),
    // The drag handle also works from the keyboard: arrow keys move the file one step.
    delegate(el.list, 'keydown', 'button[data-action="drag"]', (event, button) => {
      const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      const row = button.closest<HTMLElement>('[data-id]');
      const id = row?.dataset['id'];
      if (!delta || !row || !id) return;
      event.preventDefault();
      moveTo(id, Array.from(el.list.children).indexOf(row) + delta);
    }),
    delegate(el.list, 'change', 'select[data-ref="mode"]', onPagesEdit),
    delegate(el.list, 'input', 'input[data-ref="ranges"]', onPagesEdit),
    delegate(el.list, 'submit', 'form[data-slot="unlock"]', (event, form) => {
      event.preventDefault();
      const id = form.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const password = ref(form, 'password', HTMLInputElement).value;
      if (id && password) handlers.onUnlock(id, password);
    }),
  ];

  // --- Rendering -----------------------------------------------------------

  const createRow = (id: string): HTMLLIElement => {
    const row = cloneTemplate(el.template, HTMLLIElement);
    row.dataset['id'] = id;
    const hint = slot(row, 'pages-hint');
    hint.id = `pages-hint-${id}`;
    const { mode, ranges } = pageFields(row);
    mode.setAttribute('aria-describedby', hint.id);
    ranges.setAttribute('aria-describedby', hint.id);
    return row;
  };

  const updatePages = (row: HTMLLIElement, item: MergeItem, disabled: boolean) => {
    if (item.status !== 'ready') return;
    const { mode, ranges } = pageFields(row);
    // Only write values that differ, so the caret doesn't jump while the user types.
    if (mode.value !== item.pages.mode) mode.value = item.pages.mode;
    if (ranges.value !== item.pages.text) ranges.value = item.pages.text;
    ranges.hidden = item.pages.mode === 'all';
    mode.disabled = disabled;
    ranges.disabled = disabled;
    mode.setAttribute('aria-label', `Pages to use: ${item.file.name}`);
    ranges.setAttribute('aria-label', `Page numbers: ${item.file.name}`);

    const pages = itemPages(item);
    const hint = slot(row, 'pages-hint');
    hint.textContent = pages.ok ? pages.hint : pages.message;
    hint.dataset['tone'] = pages.ok ? 'info' : pages.tone;
    ranges.setAttribute('aria-invalid', String(!pages.ok && pages.tone === 'error'));
  };

  const updateUnlock = (row: HTMLLIElement, item: MergeItem, disabled: boolean) => {
    const form = slot(row, 'unlock');
    // Stay visible while a password is being tried, so focus has somewhere to stay.
    const locked =
      item.status === 'locked' || (item.status === 'checking' && item.password !== undefined);
    const hadFocus = form.contains(document.activeElement);
    form.hidden = !locked;
    const password = ref(form, 'password', HTMLInputElement);
    password.setAttribute('aria-label', `Password for ${item.file.name}`);
    password.disabled = disabled;
    if (!locked) password.value = '';
    // The form disappears once the file opens; keep keyboard users in the same card.
    if (hadFocus && !locked) {
      (row.querySelector<HTMLElement>('[data-ref="mode"]:not(:disabled)') ?? el.input).focus();
    }
  };

  const updateRow = (
    row: HTMLLIElement,
    item: MergeItem,
    index: number,
    count: number,
    disabled: boolean,
  ) => {
    const name = item.file.name;
    slot(row, 'index').textContent = String(index + 1);
    slot(row, 'name').textContent = name;
    slot(row, 'name').title = name;
    const meta = slot(row, 'meta');
    const size = formatBytes(item.file.size);
    // A wrong password reads as an error; a file still waiting for one doesn't.
    row.dataset['status'] = item.status === 'locked' && item.error ? 'error' : item.status;
    const key = renderKey(item);
    if (rendered.get(row) !== key) {
      rendered.set(row, key);
      const unlocked = item.password !== undefined;
      const details =
        item.status === 'ready' ? describeFile(item.info, item.file, formatDate, unlocked) : null;
      meta.textContent = metaText(item, details?.summary, size);
      renderDetails(row, details);
    }
    updatePages(row, item, disabled);
    updateUnlock(row, item, disabled);

    for (const button of row.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      const action = button.dataset['action'];
      if (action === 'up') button.disabled = index === 0;
      if (action === 'down') button.disabled = index === count - 1;
      if (action === 'drag') button.hidden = count < 2;
      button.setAttribute('aria-label', `${ACTION_LABELS[action ?? ''] ?? action}: ${name}`);
    }
  };

  /** Remember which row action had focus so it survives DOM moves and removals. */
  const captureFocus = (): { id: string; action: string; index: number } | undefined => {
    const active = document.activeElement;
    if (!(active instanceof HTMLButtonElement) || !el.list.contains(active)) return undefined;
    const row = active.closest<HTMLElement>('[data-id]');
    const id = row?.dataset['id'];
    const action = active.dataset['action'];
    if (!row || !id || !action) return undefined;
    return { id, action, index: Array.from(el.list.children).indexOf(row) };
  };

  const restoreFocus = (focus: ReturnType<typeof captureFocus>) => {
    const active = document.activeElement;
    // A focused button that just became disabled loses focus (sometimes lazily), so re-target it.
    const stillFocused =
      active instanceof HTMLButtonElement && !active.disabled && el.list.contains(active);
    if (!focus || stillFocused) return;
    const row = rows.get(focus.id);
    const target =
      row?.querySelector<HTMLButtonElement>(`button[data-action="${focus.action}"]:enabled`) ??
      row?.querySelector<HTMLButtonElement>(
        'button[data-action]:not([data-action="drag"]):not([hidden]):enabled',
      ) ??
      // Row was removed: focus the same action on the row that took its place.
      el.list.children[
        Math.min(focus.index, el.list.children.length - 1)
      ]?.querySelector<HTMLButtonElement>('button[data-action="remove"]');
    (target ?? el.input).focus();
  };

  const renderList = (items: readonly MergeItem[], disabled: boolean) => {
    const focus = captureFocus();
    const seen = new Set<string>();
    items.forEach((item, index) => {
      seen.add(item.id);
      let row = rows.get(item.id);
      if (!row) {
        row = createRow(item.id);
        rows.set(item.id, row);
      }
      updateRow(row, item, index, items.length, disabled);
      if (el.list.children[index] !== row)
        el.list.insertBefore(row, el.list.children[index] ?? null);
    });
    for (const [id, row] of rows) {
      if (seen.has(id)) continue;
      row.remove();
      rows.delete(id);
    }
    restoreFocus(focus);
  };

  const renderProgress = (phase: Phase) => {
    const merging = phase.kind === 'merging';
    // The Cancel button disappears when the merge ends; keep keyboard users in the form.
    if (!merging && el.progressRow.contains(document.activeElement)) el.merge.focus();
    el.progressRow.hidden = !merging;
    if (!merging) return;
    const { progress } = phase;
    // One step per source plus one for saving.
    el.progress.value = progress ? progress.done / (progress.total + 1) : 0;
  };

  const statusText = (state: MergeState): string => {
    const ready = readyItems(state).length;
    switch (state.phase.kind) {
      case 'merging': {
        const { progress } = state.phase;
        if (progress?.stage === 'saving') return 'Saving the new PDF…';
        if (progress && progress.total > 1) {
          return `Merging file ${progress.done + 1} of ${progress.total}…`;
        }
        return ready === 1
          ? 'Making your PDF… This happens on your device, so big files may take a moment.'
          : `Merging ${pluralize(ready, 'file')}… This happens on your device, so big files may take a moment.`;
      }
      case 'canceled':
        return ready === 1 ? 'Stopped. Nothing was saved.' : 'Merging stopped. Nothing was saved.';
      case 'done': {
        const removed = state.phase.removed ? describeRemoved(state.phase.removed) : null;
        return [`Done! ${state.phase.filename} is in your downloads.`, removed]
          .filter(Boolean)
          .join(' ');
      }
      case 'failed':
        return state.phase.message;
      case 'idle': {
        if (isChecking(state)) return 'Checking files…';
        const invalid = firstInvalidPages(state);
        if (invalid) return `Check the pages for “${invalid.file.name}”.`;
        const locked = firstLocked(state);
        if (locked) return `“${locked.file.name}” needs its password, or it will be skipped.`;
        if (isHeavy(state)) {
          return 'That’s a lot of data. Your browser may slow down or run out of memory.';
        }
        if (hasErrors(state)) return 'Files with errors will be skipped.';
        if (ready === 1) return 'Pick the pages you want to keep, or add more PDFs to merge.';
        return '';
      }
    }
  };

  return {
    render(state) {
      const merging = state.phase.kind === 'merging';
      el.panel.hidden = state.items.length === 0;
      renderList(state.items, merging);

      const ready = readyItems(state).length;
      el.summary.textContent = `${pluralize(ready, 'file')} · ${pluralize(totalPages(state), 'page')}`;
      el.merge.textContent = ready === 1 ? 'Save PDF' : 'Merge PDFs';
      el.filename.placeholder = `${defaultName(state)}.pdf`;
      el.merge.disabled = !canMerge(state);
      el.merge.setAttribute('aria-busy', String(merging));
      el.clear.disabled = merging;
      el.input.disabled = merging;
      el.status.textContent = statusText(state);
      renderProgress(state.phase);
      el.status.dataset['tone'] = state.phase.kind === 'failed' ? 'error' : 'info';
    },
    showThumbnail(id, bitmap) {
      const canvas = rows.get(id)?.querySelector('canvas[data-slot="thumb"]');
      const context =
        canvas instanceof HTMLCanvasElement ? canvas.getContext('bitmaprenderer') : null;
      if (!(canvas instanceof HTMLCanvasElement) || !context || !bitmap) {
        bitmap?.close();
        if (canvas instanceof HTMLElement) canvas.dataset['thumb'] = 'failed';
        return;
      }
      // The bitmap is drawn stretched to the canvas size, so match the page's shape first.
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      context.transferFromImageBitmap(bitmap);
      canvas.dataset['thumb'] = 'done';
    },
    destroy() {
      el.input.removeEventListener('change', onInputChange);
      el.form.removeEventListener('submit', onSubmit);
      el.cancel.removeEventListener('click', onCancel);
      el.clear.removeEventListener('click', onClear);
      cleanups.forEach((cleanup) => cleanup());
    },
  };
}
