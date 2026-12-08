import { cloneTemplate, drawBitmap, ref, slot } from '@lib/dom';
import type { Rotation } from '@lib/pdf';
import { includedPages, type PageSelection } from './pages';

export interface PageGridOptions {
  /** Draw one page (1-based); `null` leaves the tile blank. */
  requestPage(page: number): Promise<ImageBitmap | null>;
  /** The grid was closed; its pages are no longer needed. */
  onClose(): void;
}

export interface GridItem {
  readonly name: string;
  readonly pageCount: number;
  readonly selection: PageSelection;
  readonly rotations: Readonly<Record<number, Rotation>>;
}

/**
 * Show a page image turned clockwise by `turn` degrees, set through CSSOM (the CSP forbids style
 * attributes). With `shrink`, a sideways page is scaled down to stay inside the box the upright
 * one filled; tiles don't need it, because their square box fits either way.
 */
export function turnImage(canvas: HTMLCanvasElement, turn: number, shrink = false): void {
  canvas.dataset['turn'] = String(turn);
  const fit = Math.min(canvas.width, canvas.height) / Math.max(canvas.width, canvas.height);
  const scale = shrink && turn % 180 !== 0 ? ` scale(${fit})` : '';
  canvas.style.transform = turn ? `rotate(${turn}deg)${scale}` : '';
}

export interface PageGrid {
  toggle(pageCount: number): void;
  /** Tick and turn the tiles to match the item, and update labels. */
  sync(item: GridItem, disabled: boolean): void;
  close(): void;
}

/** A card's grid of page tiles. Tiles are real checkboxes; images load as they scroll in. */
export function createPageGrid(row: HTMLElement, options: PageGridOptions): PageGrid {
  const grid = slot(row, 'page-grid');
  const button = ref(row, 'show-pages', HTMLButtonElement);
  const template = slot(row, 'tile-template');
  let observer: IntersectionObserver | undefined;

  const draw = (tile: Element) => {
    const page = Number((tile as HTMLElement).dataset['page']);
    const canvas = tile.querySelector('canvas');
    void options.requestPage(page).then((bitmap) => {
      if (!bitmap || !canvas) return bitmap?.close();
      drawBitmap(canvas, bitmap);
    });
  };

  const open = (pageCount: number) => {
    if (!(template instanceof HTMLTemplateElement)) return;
    const tiles = Array.from({ length: pageCount }, (_, index) => {
      const tile = cloneTemplate(template, HTMLLIElement);
      tile.dataset['page'] = String(index + 1);
      slot(tile, 'tile-number').textContent = String(index + 1);
      return tile;
    });
    grid.replaceChildren(...tiles);
    grid.hidden = false;
    // Long documents would otherwise render every page at once; draw only what scrolls near.
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer?.unobserve(entry.target);
          draw(entry.target);
        }
      },
      { root: grid, rootMargin: '200px 0px' },
    );
    for (const tile of tiles) observer.observe(tile);
  };

  const close = () => {
    if (grid.hidden) return;
    observer?.disconnect();
    observer = undefined;
    grid.replaceChildren();
    grid.hidden = true;
    options.onClose();
  };

  return {
    toggle(pageCount) {
      if (grid.hidden) open(pageCount);
      else close();
    },
    sync({ name, pageCount, selection, rotations }, disabled) {
      const label = grid.hidden ? 'Show pages' : 'Hide pages';
      button.textContent = label;
      button.setAttribute('aria-label', `${label}: ${name}`);
      button.setAttribute('aria-expanded', String(!grid.hidden));
      button.disabled = disabled;
      if (grid.hidden) return;
      const kept = includedPages(selection, pageCount);
      for (const tile of grid.children) {
        const page = Number((tile as HTMLElement).dataset['page']);
        const box = ref(tile as HTMLElement, 'tile', HTMLInputElement);
        box.checked = kept.has(page);
        box.disabled = disabled;
        box.setAttribute('aria-label', `Page ${page} of ${name}`);
        const rotate = ref(tile as HTMLElement, 'rotate', HTMLButtonElement);
        rotate.disabled = disabled;
        rotate.setAttribute('aria-label', `Rotate page ${page} of ${name}`);
        const canvas = tile.querySelector('canvas');
        const turn = rotations[page] ?? 0;
        if (canvas && canvas.dataset['turn'] !== String(turn)) turnImage(canvas, turn);
      }
    },
    close,
  };
}
