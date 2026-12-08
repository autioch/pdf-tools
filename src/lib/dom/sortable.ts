/** Pointer distance before a press on a handle turns into a drag (so clicks stay clicks). */
const DRAG_THRESHOLD = 4;
/** Distance from the viewport edge where dragging scrolls the page. */
const SCROLL_EDGE = 48;
const SCROLL_STEP = 12;

/**
 * Where an item dragged to `y` would land, given the vertical midpoints of all items (in the same
 * coordinate space, in list order) and the index it started from. Pure, for testing.
 */
export function dropIndex(midpoints: readonly number[], y: number, from: number): number {
  let index = midpoints.filter((mid, i) => i !== from && mid < y).length;
  if (index > midpoints.length - 1) index = midpoints.length - 1;
  return index;
}

export interface SortableOptions {
  /** Selector for the drag handle inside each item. */
  readonly handle: string;
  /** Called once per finished drag that changed the position. */
  onMove(id: string, toIndex: number): void;
}

/**
 * Drag-to-reorder for the direct children of `list` (each with `data-id`), using Pointer Events
 * so mouse, pen and touch behave the same. While dragging, the item gets `data-dragging` and
 * follows the pointer; the item it would land before or after gets `data-drop="before|after"`.
 * Escape cancels. Returns a cleanup function.
 */
export function bindSortable(list: HTMLElement, options: SortableOptions): () => void {
  let drag:
    | {
        item: HTMLElement;
        id: string;
        from: number;
        startY: number;
        startScroll: number;
        midpoints: number[];
        to: number;
        active: boolean;
        pointerId: number;
        frame: number;
        lastY: number;
      }
    | undefined;

  const items = () =>
    Array.from(list.children).filter((c): c is HTMLElement => c instanceof HTMLElement);

  const clearMarks = () => {
    for (const item of items()) item.removeAttribute('data-drop');
  };

  const finish = (commit: boolean) => {
    if (!drag) return;
    const { item, id, from, to, active, frame } = drag;
    cancelAnimationFrame(frame);
    item.removeAttribute('data-dragging');
    item.style.transform = '';
    clearMarks();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('keydown', onKeyDown, true);
    drag = undefined;
    if (commit && active && to !== from) options.onMove(id, to);
  };

  const update = (clientY: number) => {
    if (!drag) return;
    const scrolled = window.scrollY - drag.startScroll;
    const dy = clientY - drag.startY + scrolled;
    if (!drag.active && Math.abs(dy) < DRAG_THRESHOLD) return;
    drag.active = true;
    drag.item.setAttribute('data-dragging', '');
    // CSSOM writes are allowed by the CSP (unlike style="" attributes in markup).
    drag.item.style.transform = `translateY(${dy}px)`;
    const y = clientY + window.scrollY;
    drag.to = dropIndex(drag.midpoints, y, drag.from);
    clearMarks();
    if (drag.to !== drag.from) {
      const others = items().filter((element) => element !== drag?.item);
      const down = drag.to > drag.from;
      others[down ? drag.to - 1 : drag.to]?.setAttribute('data-drop', down ? 'after' : 'before');
    }
  };

  const autoScroll = () => {
    if (!drag) return;
    const { lastY } = drag;
    const step =
      lastY < SCROLL_EDGE
        ? -SCROLL_STEP
        : lastY > window.innerHeight - SCROLL_EDGE
          ? SCROLL_STEP
          : 0;
    if (step !== 0 && drag.active) {
      window.scrollBy(0, step);
      update(lastY);
    }
    drag.frame = requestAnimationFrame(autoScroll);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.lastY = event.clientY;
    update(event.clientY);
    if (drag.active) event.preventDefault();
  };
  const onPointerUp = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointerId) finish(true);
  };
  const onPointerCancel = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointerId) finish(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && drag) {
      event.preventDefault();
      finish(false);
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    if (drag || event.button !== 0 || !(event.target instanceof Element)) return;
    const handle = event.target.closest(options.handle);
    const item = handle?.closest<HTMLElement>('[data-id]');
    const id = item?.dataset['id'];
    if (!handle || !item || !id || item.parentElement !== list) return;
    if (handle instanceof HTMLButtonElement && handle.disabled) return;
    event.preventDefault(); // no text selection or native drag
    const scroll = window.scrollY;
    const all = items();
    drag = {
      item,
      id,
      from: all.indexOf(item),
      startY: event.clientY,
      startScroll: scroll,
      midpoints: all.map((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top + scroll + rect.height / 2;
      }),
      to: all.indexOf(item),
      active: false,
      pointerId: event.pointerId,
      frame: 0,
      lastY: event.clientY,
    };
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown, true);
    drag.frame = requestAnimationFrame(autoScroll);
  };

  list.addEventListener('pointerdown', onPointerDown);
  return () => {
    finish(false);
    list.removeEventListener('pointerdown', onPointerDown);
  };
}
