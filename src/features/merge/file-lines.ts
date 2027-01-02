/** The list of files: one line each, with its first page, name, status and buttons. */
import { bindSortable, cloneTemplate, delegate, drawBitmap, ref, slot } from '@lib/dom';
import type { MergeActions } from './engine';
import type { MergeItem } from './state';
import { lineText } from './status-text';

export interface FileLines {
  render(items: readonly MergeItem[], disabled: boolean): void;
  /** Draw a file's first page, or leave an empty box when there is none. */
  showThumbnail(id: string, bitmap: ImageBitmap | null): void;
  destroy(): void;
}

type Move = 'up' | 'down';
const MOVES: Readonly<Record<Move, number>> = { up: -1, down: 1 };
const isMove = (value: string | undefined): value is Move => value === 'up' || value === 'down';

const LABELS: Readonly<Record<string, string>> = {
  drag: 'Drag to reorder',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove',
};

export function createFileLines(
  list: HTMLOListElement,
  template: HTMLTemplateElement,
  actions: Pick<MergeActions, 'move' | 'moveTo' | 'remove' | 'unlock'>,
  /** Where focus goes when the line it was on goes away and no line takes its place. */
  fallbackFocus: () => HTMLElement,
  announce: (message: string) => void,
): FileLines {
  const lines = new Map<string, HTMLLIElement>();

  const nameOf = (id: string) => lines.get(id)?.querySelector('[data-slot="name"]')?.textContent;
  const moveTo = (id: string, index: number) => {
    const count = list.children.length;
    if (index < 0 || index >= count) return;
    actions.moveTo(id, index);
    announce(`Moved ${nameOf(id) ?? 'the file'} to position ${index + 1} of ${count}.`);
  };

  const cleanups = [
    delegate(list, 'click', 'button[data-action]', (_event, button) => {
      const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const action = button.dataset['action'];
      if (!id) return;
      if (action === 'remove') actions.remove(id);
      else if (isMove(action)) actions.move(id, MOVES[action]);
    }),
    bindSortable(list, {
      handle: 'button[data-action="drag"]',
      onMove: (id, index) => moveTo(id, index),
    }),
    // The drag handle also works from the keyboard: arrow keys move the file one step.
    delegate(list, 'keydown', 'button[data-action="drag"]', (event, button) => {
      const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      const line = button.closest<HTMLElement>('[data-id]');
      const id = line?.dataset['id'];
      if (!delta || !line || !id) return;
      event.preventDefault();
      moveTo(id, Array.from(list.children).indexOf(line) + delta);
    }),
    delegate(list, 'submit', 'form[data-slot="unlock"]', (event, form) => {
      event.preventDefault();
      const id = form.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const password = ref(form, 'password', HTMLInputElement).value;
      if (id && password) actions.unlock(id, password);
    }),
  ];

  /** Remember which line button had focus, so it survives moves and removals. */
  const captureFocus = () => {
    const active = document.activeElement;
    if (!(active instanceof HTMLButtonElement) || !list.contains(active)) return undefined;
    const line = active.closest<HTMLElement>('[data-id]');
    const id = line?.dataset['id'];
    const action = active.dataset['action'];
    if (!line || !id || !action) return undefined;
    return { id, action, index: Array.from(list.children).indexOf(line) };
  };

  const restoreFocus = (focus: ReturnType<typeof captureFocus>) => {
    const active = document.activeElement;
    // A focused button that just became disabled loses focus (sometimes lazily), so re-target it.
    const stillFocused =
      active instanceof HTMLButtonElement && !active.disabled && list.contains(active);
    if (!focus || stillFocused) return;
    const target =
      lines
        .get(focus.id)
        ?.querySelector<HTMLButtonElement>(`button[data-action="${focus.action}"]:enabled`) ??
      lines
        .get(focus.id)
        ?.querySelector<HTMLButtonElement>(
          'button[data-action]:not([data-action="drag"]):enabled',
        ) ??
      // The line went away: the same button on the line that took its place.
      list.children[Math.min(focus.index, list.children.length - 1)]?.querySelector<HTMLElement>(
        'button[data-action="remove"]',
      );
    (target ?? fallbackFocus()).focus();
  };

  const updateUnlock = (line: HTMLLIElement, item: MergeItem, disabled: boolean) => {
    const form = slot(line, 'unlock');
    // Stays while a password is being tried, so focus has somewhere to stay.
    const locked =
      item.status === 'locked' || (item.status === 'checking' && item.password !== undefined);
    const hadFocus = form.contains(document.activeElement);
    form.hidden = !locked;
    slot(line, 'lock').hidden = !locked;
    const password = ref(form, 'password', HTMLInputElement);
    password.setAttribute('aria-label', `Password for ${item.file.name}`);
    password.disabled = disabled || item.status === 'checking';
    if (!locked) password.value = '';
    // The field goes away once the file opens; keep keyboard users on the same line.
    if (hadFocus && !locked) {
      (line.querySelector<HTMLElement>('button[data-action="remove"]') ?? fallbackFocus()).focus();
    }
  };

  const updateLine = (
    line: HTMLLIElement,
    item: MergeItem,
    index: number,
    count: number,
    disabled: boolean,
  ) => {
    const { name } = item.file;
    slot(line, 'name').textContent = name;
    slot(line, 'name').title = name;
    // A wrong password reads as an error; a file still waiting for one doesn't.
    const error = item.status === 'error' || (item.status === 'locked' && item.error !== null);
    line.dataset['status'] = error ? 'error' : item.status;
    const meta = slot(line, 'meta');
    meta.textContent = lineText(item);
    meta.dataset['tone'] = error ? 'error' : 'info';
    const thumb = line.querySelector('canvas[data-slot="thumb"]');
    const first = item.status === 'ready' ? item.info.firstPage : undefined;
    // Give the empty box the page's shape now, so drawing the page doesn't move anything.
    if (thumb instanceof HTMLCanvasElement && !thumb.dataset['thumb'] && first?.width) {
      thumb.height = Math.max(1, Math.round((thumb.width * first.height) / first.width));
    }
    // A file that can't be read has no page to show; the box stays, empty, to keep lines aligned.
    if (thumb instanceof HTMLElement && (item.status === 'error' || item.status === 'locked')) {
      thumb.dataset['thumb'] = 'failed';
    }
    updateUnlock(line, item, disabled);
    for (const button of line.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      const action = button.dataset['action'] ?? '';
      if (action === 'up') button.disabled = disabled || index === 0;
      if (action === 'down') button.disabled = disabled || index === count - 1;
      if (action === 'drag') button.hidden = count < 2;
      if (action === 'remove') button.disabled = disabled;
      button.setAttribute('aria-label', `${LABELS[action] ?? action}: ${name}`);
    }
  };

  return {
    render(items, disabled) {
      const focus = captureFocus();
      const seen = new Set<string>();
      items.forEach((item, index) => {
        seen.add(item.id);
        let line = lines.get(item.id);
        if (!line) {
          line = cloneTemplate(template, HTMLLIElement);
          line.dataset['id'] = item.id;
          lines.set(item.id, line);
        }
        updateLine(line, item, index, items.length, disabled);
        if (list.children[index] !== line) list.insertBefore(line, list.children[index] ?? null);
      });
      for (const [id, line] of lines) {
        if (seen.has(id)) continue;
        line.remove();
        lines.delete(id);
      }
      restoreFocus(focus);
    },
    showThumbnail(id, bitmap) {
      const canvas = lines.get(id)?.querySelector('canvas[data-slot="thumb"]');
      const shown = canvas instanceof HTMLCanvasElement && bitmap && drawBitmap(canvas, bitmap);
      if (!shown) bitmap?.close();
      if (canvas instanceof HTMLElement) canvas.dataset['thumb'] = shown ? 'done' : 'failed';
    },
    destroy() {
      cleanups.forEach((cleanup) => cleanup());
    },
  };
}
