/**
 * The "signature or stamp" part of the file cards once someone adds an image: rendering and
 * reading its fields, and the preview. Loaded on first use; until then the view only shows the
 * "Add" button.
 */
import { delegate, drawBitmap, ref, slot } from '@lib/dom';
import { isStampPages, isStampSpot, type StampSettings } from './stamp';
import { itemStamp, type MergeItem } from './state';

/** Settings the fields can change; the image itself comes from the file input. */
export type StampPatch = Partial<Omit<StampSettings, 'image'>>;

const fields = (row: HTMLElement) => ({
  file: ref(row, 'stamp-file', HTMLInputElement),
  remove: ref(row, 'stamp-remove', HTMLButtonElement),
  white: ref(row, 'stamp-white', HTMLInputElement),
  pages: ref(row, 'stamp-pages', HTMLSelectElement),
  page: ref(row, 'stamp-page', HTMLInputElement),
  spot: ref(row, 'stamp-spot', HTMLSelectElement),
  size: ref(row, 'stamp-size', HTMLInputElement),
});

/** Point the fields at their hint, once per card. */
function describeFields(row: HTMLElement, id: string): void {
  const hint = slot(row, 'stamp-hint');
  if (hint.id) return;
  hint.id = `stamp-hint-${id}`;
  for (const field of Object.values(fields(row))) {
    field.setAttribute('aria-describedby', hint.id);
  }
}

/** The settings as the user has them now. */
function readStampFields(row: HTMLElement): StampPatch {
  const { white, pages, page, spot, size } = fields(row);
  return {
    removeWhite: white.checked,
    ...(isStampPages(pages.value) && { pages: pages.value }),
    page: page.value,
    ...(isStampSpot(spot.value) && { spot: spot.value }),
    size: Number(size.value),
  };
}

/** Numbers for images, so the preview key changes when a new image is chosen. */
const imageIds = new WeakMap<File, number>();
let nextImageId = 1;
const imageId = (file: File) => {
  let id = imageIds.get(file);
  if (id === undefined) {
    id = nextImageId++;
    imageIds.set(file, id);
  }
  return id;
};

/** What the preview shows, as a string: drawn again only when it changes. */
function previewKey(item: MergeItem): string | null {
  if (item.status !== 'ready' || !item.stamp) return null;
  const target = itemStamp(item);
  const page = target?.ok ? target.pages[0] : undefined;
  if (page === undefined) return null;
  const { image, removeWhite, spot, size } = item.stamp;
  const turn = item.rotations?.[page] ?? 0;
  return [imageId(image), removeWhite, page, turn, spot, size].join(' ');
}

function syncStampFields(
  row: HTMLElement,
  item: MergeItem,
  shown: boolean,
  disabled: boolean,
): void {
  const box = slot(row, 'stamp');
  box.hidden = !shown || item.status !== 'ready';
  if (box.hidden || item.status !== 'ready') return;

  describeFields(row, item.id);
  const name = item.file.name;
  const { file, remove, white, pages, page, spot, size } = fields(row);
  const stamp = item.stamp;
  slot(row, 'stamp-add').hidden = stamp !== undefined;
  slot(row, 'stamp-fields').hidden = stamp === undefined;
  file.disabled = disabled;
  file.setAttribute('aria-label', `Add a signature or stamp: ${name}`);
  const hint = slot(row, 'stamp-hint');
  if (!stamp) {
    // A message from a rejected image stays until the next try.
    if (hint.dataset['tone'] !== 'error') hint.textContent = '';
    return;
  }
  slot(row, 'stamp-name').textContent = stamp.image.name;
  slot(row, 'stamp-name').title = stamp.image.name;
  white.checked = stamp.removeWhite;
  pages.value = stamp.pages;
  // Only write values that differ, so the caret doesn't jump while the user types.
  if (page.value !== stamp.page) page.value = stamp.page;
  page.hidden = stamp.pages !== 'number';
  spot.value = stamp.spot;
  if (size.value !== String(stamp.size)) size.value = String(stamp.size);
  remove.setAttribute('aria-label', `Remove the signature or stamp: ${name}`);
  white.setAttribute('aria-label', `Remove white background: ${name}`);
  pages.setAttribute('aria-label', `Pages to put it on: ${name}`);
  page.setAttribute('aria-label', `Page number for the signature or stamp: ${name}`);
  spot.setAttribute('aria-label', `Where on the page: ${name}`);
  size.setAttribute('aria-label', `Size of the signature or stamp: ${name}`);
  size.setAttribute('aria-valuetext', `${stamp.size}% of the page width`);
  for (const field of [remove, white, pages, page, spot, size]) field.disabled = disabled;

  const target = itemStamp(item);
  hint.dataset['tone'] = target?.ok === false ? 'error' : 'info';
  hint.textContent =
    target?.ok === false
      ? target.message
      : 'The image becomes part of the page. It isn’t a digital signature.';
  page.setAttribute('aria-invalid', String(target?.ok === false));
}

function showStampProblem(row: HTMLElement, message: string): void {
  const hint = slot(row, 'stamp-hint');
  hint.dataset['tone'] = 'error';
  hint.textContent = message;
}

/** Draw the preview, or hide it when there's none. */
function showStampPreview(row: HTMLElement, bitmap: ImageBitmap | null): void {
  const canvas = slot(row, 'stamp-preview');
  if (!(canvas instanceof HTMLCanvasElement)) return;
  slot(row, 'stamp-preview-box').hidden = !(bitmap && drawBitmap(canvas, bitmap));
}

export interface StampHandlers {
  onStamp(id: string, patch: StampPatch | null): void;
  onStampPreview(id: string): Promise<ImageBitmap | null>;
}

export interface StampUi {
  /** Show the part on ready files, outside "Pages as images" (images are drawn from the file). */
  sync(row: HTMLElement, item: MergeItem, shown: boolean, disabled: boolean): void;
  /** Show an image that couldn't be used, under the "Add" button. */
  problem(row: HTMLElement, message: string): void;
  /** A card went away. */
  forget(id: string): void;
  destroy(): void;
}

/** Take over the signature or stamp part of the cards in `list`. */
export function createStampUi(list: HTMLElement, handlers: StampHandlers): StampUi {
  /** The preview each card shows (or is drawing), so it's drawn again only on a change. */
  const previews = new Map<string, string | null>();
  const updatePreview = (row: HTMLElement, item: MergeItem, shown: boolean) => {
    const key = shown ? previewKey(item) : null;
    if (previews.get(item.id) === key) return;
    previews.set(item.id, key);
    if (key === null) {
      showStampPreview(row, null);
      return;
    }
    void handlers.onStampPreview(item.id).then((bitmap) => {
      // A newer change asked for another drawing in the meantime.
      if (previews.get(item.id) !== key) bitmap?.close();
      else showStampPreview(row, bitmap);
    });
  };
  const onEdit = (_event: Event, field: HTMLElement) => {
    const row = field.closest<HTMLElement>('[data-id]');
    const id = row?.dataset['id'];
    if (row && id) handlers.onStamp(id, readStampFields(row));
  };
  const cleanups = [
    delegate(list, 'click', 'button[data-ref="stamp-remove"]', (_event, button) => {
      const row = button.closest<HTMLElement>('[data-id]');
      const id = row?.dataset['id'];
      if (!row || !id) return;
      handlers.onStamp(id, null);
      ref(row, 'stamp-file', HTMLInputElement).focus();
    }),
    ...(['stamp-white', 'stamp-pages', 'stamp-spot'] as const).map((name) =>
      delegate(list, 'change', `[data-ref="${name}"]`, onEdit),
    ),
    ...(['stamp-page', 'stamp-size'] as const).map((name) =>
      delegate(list, 'input', `[data-ref="${name}"]`, onEdit),
    ),
  ];
  return {
    sync(row, item, shown, disabled) {
      syncStampFields(row, item, shown, disabled);
      updatePreview(row, item, shown);
    },
    problem: showStampProblem,
    forget: (id) => previews.delete(id),
    destroy: () => cleanups.forEach((cleanup) => cleanup()),
  };
}
