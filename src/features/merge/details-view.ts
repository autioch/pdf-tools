/**
 * A file's details, opened from its line: pages and the page grid, how an image fits its page,
 * text recognition, signature or stamp, notes and facts. Loaded the first time someone opens a
 * file's details, so the empty page doesn't carry it.
 */
import { cloneTemplate, delegate, ref, slot } from '@lib/dom';
import { isOcrLanguage } from '@lib/ocr';
import { formatBytes } from '@shared';
import { describeBlank, looksScanned } from './describe';
import type { MergeActions } from './engine';
import { createDateFormatter, describeFile, type FileDetails } from './file-details';
import { createPageGrid, type PageGrid } from './page-grid';
import { isPageMode, togglePage } from './pages';
import { initSplitFields, readSplitFields, syncSplitFields } from './split-fields';
import type { StampUi } from './stamp-fields';
import { blankStillIn, itemPages, type MergeItem, type OutputMode } from './state';

export type DetailsActions = Pick<
  MergeActions,
  | 'duplicate'
  | 'setPages'
  | 'setSplit'
  | 'leaveOutBlank'
  | 'setImageFit'
  | 'setOcr'
  | 'setOcrLanguage'
  | 'useStampImage'
  | 'setStamp'
  | 'stampPreview'
  | 'pageImage'
  | 'releasePages'
  | 'rotatePage'
>;

export interface DetailsView {
  /** Fill a file's details box, making its fields the first time. */
  render(box: HTMLElement, item: MergeItem, disabled: boolean, output: OutputMode): void;
  /** The details were closed or the file went away: stop drawing its pages. */
  close(id: string): void;
  forget(id: string): void;
  destroy(): void;
}

const FACT_KEYS = [
  'pages',
  'pageSize',
  'fileSize',
  'fileSaved',
  'title',
  'author',
  'madeWith',
  'version',
  'created',
  'modified',
  'interactive',
  'accessibility',
] as const;

const pageFields = (box: HTMLElement) => ({
  mode: ref(box, 'mode', HTMLSelectElement),
  ranges: ref(box, 'ranges', HTMLInputElement),
  keepOrder: ref(box, 'keep-order', HTMLInputElement),
});

/** Set a field's value only when it differs: writing the same value back moves the caret. */
const sync = (input: HTMLInputElement | HTMLSelectElement, value: string) => {
  if (input.value !== value) input.value = value;
};

function renderFacts(box: HTMLElement, details: FileDetails): void {
  const excerpt = slot(box, 'excerpt');
  excerpt.hidden = details.excerpt === null;
  excerpt.textContent = details.excerpt ? `“${details.excerpt}”` : '';
  excerpt.title = details.excerpt ?? '';
  for (const key of FACT_KEYS) {
    const cell = slot(box, `fact-${key}`);
    const value = details.facts[key];
    cell.textContent = value ?? '—';
    cell.title = value ?? '';
    cell.toggleAttribute('data-unknown', value === null);
  }
  const list = slot(box, 'notices');
  const template = slot(box, 'notice-template');
  list.replaceChildren();
  list.hidden = details.notices.length === 0;
  if (template instanceof HTMLTemplateElement) {
    for (const notice of details.notices) {
      const item = cloneTemplate(template, HTMLLIElement);
      item.dataset['tone'] = notice.tone;
      slot(item, 'notice-text').textContent = notice.text;
      list.append(item);
    }
  }
  const bar = slot(box, 'size-bar');
  for (const part of details.sizeParts) {
    const segment = bar.querySelector<HTMLElement>(`[data-part="${part.key}"]`);
    // CSSOM writes are allowed by the CSP (unlike style="" attributes in markup).
    if (segment) segment.style.width = `${(part.share * 100).toFixed(2)}%`;
    const label = slot(box, `size-${part.key}`);
    label.textContent = formatBytes(part.bytes);
    label.parentElement?.toggleAttribute('data-empty', part.bytes === 0);
  }
  slot(box, 'fonts').hidden = details.fonts === null;
  slot(box, 'fonts-list').textContent = details.fonts ?? '';
}

export function createDetailsView(
  list: HTMLElement,
  template: HTMLTemplateElement,
  actions: DetailsActions,
): DetailsView {
  const grids = new Map<string, PageGrid>();
  /** The file each box shows now, for the event handlers. */
  const latest = new Map<string, MergeItem>();
  /** The facts rendered per box, so a render without changes leaves them alone. */
  const shownFacts = new WeakMap<HTMLElement, object>();
  const formatDate = createDateFormatter();
  let stampUi: StampUi | undefined;
  const loadStampUi = async () => {
    const { createStampUi } = await import('./stamp-fields');
    stampUi ??= createStampUi(list, actions);
    return stampUi;
  };

  const idOf = (element: Element) => element.closest<HTMLElement>('[data-id]')?.dataset['id'];
  const boxOf = (element: Element) =>
    element.closest<HTMLElement>('[data-id]')?.querySelector<HTMLElement>('[data-slot="details"]');
  const readyItem = (element: Element) => {
    const id = idOf(element);
    const item = id === undefined ? undefined : latest.get(id);
    return item?.status === 'ready' ? item : undefined;
  };

  const onPagesEdit = (_event: Event, field: HTMLElement) => {
    const id = idOf(field);
    const box = boxOf(field);
    if (!id || !box) return;
    const { mode, ranges, keepOrder } = pageFields(box);
    if (!isPageMode(mode.value)) return;
    actions.setPages(id, { mode: mode.value, text: ranges.value, keepOrder: keepOrder.checked });
  };

  const onSplitEdit = (_event: Event, field: HTMLElement) => {
    const id = idOf(field);
    const box = boxOf(field);
    const split = box ? readSplitFields(box) : null;
    if (id && split) actions.setSplit(id, split);
  };

  const cleanups = [
    delegate(list, 'change', 'select[data-ref="mode"]', onPagesEdit),
    delegate(list, 'input', 'input[data-ref="ranges"]', onPagesEdit),
    delegate(list, 'change', 'input[data-ref="keep-order"]', onPagesEdit),
    delegate(list, 'click', 'button[data-ref="show-pages"]', (_event, button) => {
      const item = readyItem(button);
      const box = boxOf(button);
      if (!item || !box) return;
      grids.get(item.id)?.toggle(item.info.pageCount);
      syncGrid(item, false);
    }),
    delegate(list, 'click', 'button[data-ref="leave-out-blank"]', (_event, button) => {
      const id = idOf(button);
      if (!id) return;
      actions.leaveOutBlank(id);
      // The button goes away with its notice; keep keyboard users on the page selection.
      boxOf(button)?.querySelector<HTMLElement>('[data-ref="ranges"]:not([hidden])')?.focus();
    }),
    delegate(list, 'click', 'button[data-ref="rotate"]', (_event, button) => {
      const id = idOf(button);
      const page = Number(button.closest<HTMLElement>('[data-page]')?.dataset['page']);
      if (id && page) actions.rotatePage(id, page);
    }),
    delegate(list, 'change', 'input[data-ref="tile"]', (_event, box) => {
      const item = readyItem(box);
      const page = Number(box.closest<HTMLElement>('[data-page]')?.dataset['page']);
      if (!item || !(box instanceof HTMLInputElement)) return;
      actions.setPages(item.id, togglePage(item.pages, item.info.pageCount, page, box.checked));
    }),
    delegate(list, 'change', 'select[data-ref="fit"]', (_event, select) => {
      const id = idOf(select);
      const { value } = select as HTMLSelectElement;
      if (id && (value === 'a4' || value === 'image')) actions.setImageFit(id, value);
    }),
    delegate(list, 'change', 'input[data-ref="ocr"]', (_event, box) => {
      const id = idOf(box);
      if (id && box instanceof HTMLInputElement) actions.setOcr(id, box.checked);
    }),
    delegate(list, 'change', 'select[data-ref="ocr-language"]', (_event, select) => {
      const id = idOf(select);
      const { value } = select as HTMLSelectElement;
      if (id && isOcrLanguage(value)) actions.setOcrLanguage(id, value);
    }),
    delegate(list, 'change', 'input[data-ref="stamp-file"]', (_event, input) => {
      const id = idOf(input);
      const box = boxOf(input);
      const image = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
      if (input instanceof HTMLInputElement) input.value = ''; // allow choosing the same image again
      if (!box || !id || !image) return;
      void loadStampUi().then(async (ui) => {
        const problem = await actions.useStampImage(id, image);
        if (problem) ui.problem(box, problem);
        // The fields replace the "Add" button; keep keyboard users in the same place.
        else ref(box, 'stamp-remove', HTMLButtonElement).focus();
      });
    }),
    delegate(list, 'change', 'select[data-ref="split-mode"]', onSplitEdit),
    delegate(
      list,
      'input',
      'input[data-ref="split-every"], input[data-ref="split-ranges"]',
      onSplitEdit,
    ),
    delegate(list, 'click', 'button[data-ref="duplicate"]', (_event, button) => {
      const id = idOf(button);
      if (id) actions.duplicate(id);
    }),
  ];

  const syncGrid = (item: MergeItem, disabled: boolean) => {
    if (item.status !== 'ready') return;
    grids.get(item.id)?.sync(
      {
        name: item.file.name,
        pageCount: item.info.pageCount,
        selection: item.pages,
        rotations: item.rotations ?? {},
      },
      disabled,
    );
  };

  /** Make the fields inside an empty box, with ids to tie hints and the grid to them. */
  const build = (box: HTMLElement, id: string) => {
    box.append(cloneTemplate(template, HTMLElement));
    const hint = slot(box, 'pages-hint');
    hint.id = `pages-hint-${id}`;
    const { mode, ranges } = pageFields(box);
    mode.setAttribute('aria-describedby', hint.id);
    ranges.setAttribute('aria-describedby', hint.id);
    initSplitFields(box, id);
    const grid = slot(box, 'page-grid');
    grid.id = `page-grid-${id}`;
    ref(box, 'show-pages', HTMLButtonElement).setAttribute('aria-controls', grid.id);
    grids.set(
      id,
      createPageGrid(box, {
        requestPage: (page) => actions.pageImage(id, page),
        onClose: () => actions.releasePages(id),
      }),
    );
  };

  const renderPages = (box: HTMLElement, item: MergeItem, disabled: boolean) => {
    if (item.status !== 'ready') return;
    const name = item.file.name;
    const { mode, ranges, keepOrder } = pageFields(box);
    sync(mode, item.pages.mode);
    sync(ranges, item.pages.text);
    ranges.hidden = item.pages.mode === 'all';
    slot(box, 'keep-order').hidden = item.pages.mode !== 'only';
    keepOrder.checked = item.pages.keepOrder === true;
    keepOrder.setAttribute('aria-label', `Keep the order I type: ${name}`);
    for (const field of [mode, ranges, keepOrder]) field.disabled = disabled;
    mode.setAttribute('aria-label', `Pages to use: ${name}`);
    ranges.setAttribute('aria-label', `Page numbers: ${name}`);
    const pages = itemPages(item);
    const hint = slot(box, 'pages-hint');
    hint.textContent = pages.ok ? pages.hint : pages.message;
    hint.dataset['tone'] = pages.ok ? 'info' : pages.tone;
    ranges.setAttribute('aria-invalid', String(!pages.ok && pages.tone === 'error'));
    const blank = blankStillIn(item);
    slot(box, 'blank').hidden = blank.length === 0;
    slot(box, 'blank-text').textContent = describeBlank(blank) ?? '';
    const leaveOut = ref(box, 'leave-out-blank', HTMLButtonElement);
    leaveOut.disabled = disabled;
    leaveOut.setAttribute('aria-label', `Leave them out: ${name}`);
    syncGrid(item, disabled);
  };

  const renderOptions = (
    box: HTMLElement,
    item: MergeItem,
    disabled: boolean,
    output: OutputMode,
  ) => {
    if (item.status !== 'ready') return;
    const name = item.file.name;
    slot(box, 'fit-row').hidden = !item.converted;
    const fit = ref(box, 'fit', HTMLSelectElement);
    fit.value = item.fit ?? 'a4';
    fit.disabled = disabled;
    fit.setAttribute('aria-label', `Image page: ${name}`);

    // Saved images are pictures of the pages: there is no text layer to add. A text file needs
    // text on the page, so every file may read its pictures.
    slot(box, 'ocr').hidden =
      output === 'images' || (output !== 'text' && !looksScanned(item.info));
    const ocr = ref(box, 'ocr', HTMLInputElement);
    ocr.checked = item.ocr !== undefined;
    ocr.disabled = disabled;
    ocr.setAttribute('aria-label', `Make the text searchable: ${name}`);
    const language = ref(box, 'ocr-language', HTMLSelectElement);
    language.hidden = item.ocr === undefined;
    if (item.ocr) language.value = item.ocr;
    language.disabled = disabled;
    language.setAttribute('aria-label', `Language of the text: ${name}`);

    syncSplitFields(box, item, output === 'split', disabled);

    const stamps = output === 'merge' || output === 'split';
    if (item.stamp && !stampUi) void loadStampUi().then(() => renderStamp(box, item, disabled));
    renderStamp(box, item, disabled, stamps);

    const duplicate = ref(box, 'duplicate', HTMLButtonElement);
    duplicate.disabled = disabled;
    duplicate.setAttribute('aria-label', `Duplicate: ${name}`);
  };

  const renderStamp = (box: HTMLElement, item: MergeItem, disabled: boolean, shown = true) => {
    if (stampUi) {
      stampUi.sync(box, item, shown, disabled);
      return;
    }
    slot(box, 'stamp').hidden = !shown || item.status !== 'ready';
    const file = ref(box, 'stamp-file', HTMLInputElement);
    file.disabled = disabled;
    file.setAttribute('aria-label', `Add a signature or stamp: ${item.file.name}`);
  };

  return {
    render(box, item, disabled, output) {
      latest.set(item.id, item);
      if (box.childElementCount === 0) build(box, item.id);
      if (item.status !== 'ready') return;
      if (shownFacts.get(box) !== item.info) {
        shownFacts.set(box, item.info);
        renderFacts(
          box,
          describeFile(item.info, item.file, formatDate, item.password !== undefined),
        );
      }
      renderPages(box, item, disabled);
      renderOptions(box, item, disabled, output);
    },
    close(id) {
      grids.get(id)?.close();
      const item = latest.get(id);
      if (item) syncGrid(item, false);
    },
    forget(id) {
      grids.get(id)?.close();
      grids.delete(id);
      latest.delete(id);
      stampUi?.forget(id);
    },
    destroy() {
      cleanups.forEach((cleanup) => cleanup());
      stampUi?.destroy();
    },
  };
}
