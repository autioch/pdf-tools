import { cloneTemplate, delegate, bindDropzone, ref, slot } from '@lib/dom';
import { formatBytes, pluralize } from '@shared';
import { createDateFormatter, describeFile } from './describe';
import { renderDetails } from './file-card';
import {
  canMerge,
  hasErrors,
  isChecking,
  MIN_FILES_TO_MERGE,
  readyItems,
  totalPages,
  type MergeItem,
  type MergeState,
} from './state';

export interface MergeViewHandlers {
  onAdd(files: File[]): void;
  onRemove(id: string): void;
  onMove(id: string, delta: number): void;
  onClear(): void;
  onMerge(filename: string): void;
}

export interface MergeView {
  render(state: MergeState): void;
  destroy(): void;
}

type Action = 'up' | 'down' | 'remove';
const MOVES: Record<Action, number> = { up: -1, down: 1, remove: 0 };
const isAction = (value: string | undefined): value is Action =>
  value !== undefined && value in MOVES;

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
    template: ref(root, 'item-template', HTMLTemplateElement),
  };
  const rows = new Map<string, HTMLLIElement>();
  /** Items are immutable, so an unchanged reference means the details are already up to date. */
  const rendered = new WeakMap<HTMLLIElement, MergeItem>();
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

  el.input.addEventListener('change', onInputChange);
  el.form.addEventListener('submit', onSubmit);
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
  ];

  // --- Rendering -----------------------------------------------------------

  const createRow = (id: string): HTMLLIElement => {
    const row = cloneTemplate(el.template, HTMLLIElement);
    row.dataset['id'] = id;
    return row;
  };

  const updateRow = (row: HTMLLIElement, item: MergeItem, index: number, count: number) => {
    const name = item.file.name;
    slot(row, 'index').textContent = String(index + 1);
    slot(row, 'name').textContent = name;
    slot(row, 'name').title = name;
    const meta = slot(row, 'meta');
    const size = formatBytes(item.file.size);
    row.dataset['status'] = item.status;
    if (rendered.get(row) !== item) {
      rendered.set(row, item);
      const details =
        item.status === 'ready' ? describeFile(item.info, item.file, formatDate) : null;
      meta.textContent =
        item.status === 'error' ? item.error : (details?.summary ?? `Checking… · ${size}`);
      renderDetails(row, details);
    }

    for (const button of row.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      const action = button.dataset['action'];
      if (action === 'up') button.disabled = index === 0;
      if (action === 'down') button.disabled = index === count - 1;
      const label = action === 'remove' ? 'Remove' : `Move ${action}`;
      button.setAttribute('aria-label', `${label}: ${name}`);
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
      row?.querySelector<HTMLButtonElement>('button[data-action]:enabled') ??
      // Row was removed: focus the same action on the row that took its place.
      el.list.children[
        Math.min(focus.index, el.list.children.length - 1)
      ]?.querySelector<HTMLButtonElement>('button[data-action="remove"]');
    (target ?? el.input).focus();
  };

  const renderList = (items: readonly MergeItem[]) => {
    const focus = captureFocus();
    const seen = new Set<string>();
    items.forEach((item, index) => {
      seen.add(item.id);
      let row = rows.get(item.id);
      if (!row) {
        row = createRow(item.id);
        rows.set(item.id, row);
      }
      updateRow(row, item, index, items.length);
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

  const statusText = (state: MergeState): string => {
    switch (state.phase.kind) {
      case 'merging':
        return `Merging ${pluralize(readyItems(state).length, 'file')}… This happens on your device, so big files may take a moment.`;
      case 'done':
        return `Done! ${state.phase.filename} is in your downloads.`;
      case 'failed':
        return state.phase.message;
      case 'idle':
        if (isChecking(state)) return 'Checking files…';
        if (state.items.length > 0 && readyItems(state).length < MIN_FILES_TO_MERGE) {
          const missing = MIN_FILES_TO_MERGE - readyItems(state).length;
          return missing === 1
            ? 'Add one more PDF and you’re ready to merge.'
            : `Add at least ${MIN_FILES_TO_MERGE} PDFs to merge.`;
        }
        if (hasErrors(state)) return 'Files with errors will be skipped.';
        return '';
    }
  };

  return {
    render(state) {
      const merging = state.phase.kind === 'merging';
      el.panel.hidden = state.items.length === 0;
      renderList(state.items);

      const ready = readyItems(state).length;
      el.summary.textContent = `${pluralize(ready, 'file')} · ${pluralize(totalPages(state), 'page')}`;
      el.merge.disabled = !canMerge(state);
      el.merge.setAttribute('aria-busy', String(merging));
      el.clear.disabled = merging;
      el.input.disabled = merging;
      el.status.textContent = statusText(state);
      el.status.dataset['tone'] = state.phase.kind === 'failed' ? 'error' : 'info';
    },
    destroy() {
      el.input.removeEventListener('change', onInputChange);
      el.form.removeEventListener('submit', onSubmit);
      el.clear.removeEventListener('click', onClear);
      cleanups.forEach((cleanup) => cleanup());
    },
  };
}
