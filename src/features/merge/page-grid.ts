import { cloneTemplate, drawBitmap, ref, slot } from '@lib/dom';
import { includedPages, type PageSelection } from './pages';

export interface PageGridOptions {
  /** Draw one page (1-based); `null` leaves the tile blank. */
  requestPage(page: number): Promise<ImageBitmap | null>;
  /** The grid was closed; its pages are no longer needed. */
  onClose(): void;
}

export interface PageGrid {
  toggle(pageCount: number): void;
  /** Tick the tiles to match the selection and update labels. */
  sync(selection: PageSelection, pageCount: number, name: string, disabled: boolean): void;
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
      if (bitmap && canvas) drawBitmap(canvas, bitmap);
      else bitmap?.close();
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
    sync(selection, pageCount, name, disabled) {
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
      }
    },
    close,
  };
}
