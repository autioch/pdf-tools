import {
  bindDropzone,
  bindSortable,
  cloneTemplate,
  delegate,
  drawBitmap,
  ref,
  slot,
} from '@lib/dom';
import type { OcrLanguage } from '@lib/ocr';
import type { ImageFit, PageNumberPosition, PageSize, PdfReport } from '@lib/pdf';
import { formatBytes, pluralize } from '@shared';
import {
  createDateFormatter,
  describeBlank,
  describeFile,
  describeRemoved,
  describeSigned,
  looksScanned,
  pageSizeHint,
  passwordHint,
} from './describe';
import { renderDetails } from './file-card';
import { createPageGrid, turnImage, type PageGrid } from './page-grid';
import { estimateText, shrinkAdvice } from './estimate';
import { isPageMode, togglePage, type PageSelection } from './pages';
import { initSplitFields, readSplitFields, syncSplitFields } from './split-fields';
import type { StampPatch, StampUi } from './stamp-fields';
import type { SplitSelection } from './split';
import {
  blankStillIn,
  canMerge,
  defaultName,
  estimateSize,
  firstInvalidPages,
  firstInvalidParts,
  firstInvalidStamp,
  firstLocked,
  hasErrors,
  hasRestrictions,
  isChecking,
  isHeavy,
  itemPages,
  readyItems,
  totalPages,
  totalParts,
  type MergeItem,
  type MergeState,
  type ListView,
  type OutputMode,
  type ShrinkLevel,
  type WatermarkPatch,
  isWatermarkPosition,
  isWatermarkStrength,
  type ImageDpi,
  type ImageFormat,
  isImageDpi,
  isImageFormat,
  outputExtension,
  isShrinkLevel,
  isPageNumberPosition,
  isPageSize,
  type Phase,
  type MarginPatch,
  isOutputMode,
  marginsProblem,
} from './state';
import { SIDES, isMarginMode, marginHint } from './margins';
import { compareStatus, syncCompareCells } from './compare-view';

export interface MergeViewHandlers {
  onAdd(files: File[]): void;
  onRemove(id: string): void;
  /** Copy a file's card, with its settings, right after it. */
  onDuplicate(id: string): void;
  onMove(id: string, delta: number): void;
  onMoveTo(id: string, index: number): void;
  onPages(id: string, pages: PageSelection): void;
  /** "Leave them out": drop the pages that look blank from a file's selection. */
  onLeaveOutBlank(id: string): void;
  onSplit(id: string, split: SplitSelection): void;
  /** Change how an image sits on its page. */
  onImageFit(id: string, fit: ImageFit): void;
  /** Text recognition turned on or off for a file. */
  onOcr(id: string, enabled: boolean): void;
  /** The language of a file's text changed. */
  onOcrLanguage(id: string, language: OcrLanguage): void;
  /** An image chosen as a file's signature or stamp; resolves to a problem to show, if any. */
  onStampFile(id: string, image: File): Promise<string | null>;
  /** The signature or stamp settings changed, or (`null`) it was removed. */
  onStamp(id: string, patch: StampPatch | null): void;
  /** Draw the page that gets a file's signature or stamp, with it in place. */
  onStampPreview(id: string): Promise<ImageBitmap | null>;
  onOutput(output: OutputMode): void;
  /** "Pages as images": JPEG or PNG. */
  onImageFormat(format: ImageFormat): void;
  /** "Pages as images": the resolution. */
  onImageDpi(dpi: ImageDpi): void;
  /** Files shown as cards or as table rows. */
  onView(view: ListView): void;
  /** "Make it smaller" turned off (null) or set to a level. */
  onShrink(level: ShrinkLevel | null): void;
  /** "Keep diagrams and screenshots sharp" ticked or not. */
  onKeepSharp(keep: boolean): void;
  onPageSize(size: PageSize | null): void;
  onPageNumbers(position: PageNumberPosition | null): void;
  /** Any of the watermark settings changed. */
  onWatermark(patch: WatermarkPatch): void;
  /** Any of the margin settings changed. */
  onMargins(patch: MarginPatch): void;
  /** "Flatten forms and notes" ticked or not. */
  onFlatten(flatten: boolean): void;
  /** "Protect with a password" ticked or not. */
  onProtect(protect: boolean): void;
  /** The password for the result changed. */
  onPassword(password: string): void;
  /** "Remove the restrictions" ticked or not. */
  onRemoveRestrictions(remove: boolean): void;
  /** Draw one page (1-based) of a file for the page grid. */
  onPageImage(id: string, page: number): Promise<ImageBitmap | null>;
  /** A file's page grid was closed. */
  onPagesHidden(id: string): void;
  /** Turn one page (1-based) of a file a further 90° clockwise. */
  onRotate(id: string, page: number): void;
  onUnlock(id: string, password: string): void;
  onClear(): void;
  /** Save the result; empty strings mean the defaults (file name, title) or none (author). */
  onMerge(filename: string, title: string, author: string): void;
  onCancel(): void;
}

export interface MergeView {
  render(state: MergeState): void;
  /** Draw a file's first-page thumbnail, or hide its placeholder when there is none. */
  showThumbnail(id: string, bitmap: ImageBitmap | null): void;
  destroy(): void;
}

type Action = 'up' | 'down' | 'remove' | 'duplicate';
const MOVES: Record<Action, number> = { up: -1, down: 1, remove: 0, duplicate: 0 };
const isAction = (value: string | undefined): value is Action =>
  value !== undefined && value in MOVES;

const ACTION_LABELS: Record<string, string> = {
  drag: 'Drag to reorder',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove',
  duplicate: 'Duplicate',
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
  keepOrder: ref(row, 'keep-order', HTMLInputElement),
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
    output: ref(root, 'output', HTMLFieldSetElement),
    imageOptions: ref(root, 'image-options', HTMLElement),
    imageFormat: ref(root, 'image-format', HTMLSelectElement),
    imageDpi: ref(root, 'image-dpi', HTMLSelectElement),
    pdfOptions: ref(root, 'pdf-options', HTMLElement),
    view: ref(root, 'view', HTMLFieldSetElement),
    listBox: ref(root, 'list-box', HTMLElement),
    shrink: ref(root, 'shrink', HTMLInputElement),
    shrinkLevel: ref(root, 'shrink-level', HTMLSelectElement),
    keepSharpRow: ref(root, 'keep-sharp-row', HTMLElement),
    keepSharp: ref(root, 'keep-sharp', HTMLInputElement),
    shrinkHint: ref(root, 'shrink-hint', HTMLElement),
    shrinkAdvice: ref(root, 'shrink-advice', HTMLElement),
    pageSize: ref(root, 'page-size', HTMLSelectElement),
    pageSizeHint: ref(root, 'page-size-hint', HTMLElement),
    numbers: ref(root, 'numbers', HTMLInputElement),
    numbersAt: ref(root, 'numbers-at', HTMLSelectElement),
    flatten: ref(root, 'flatten', HTMLInputElement),
    watermark: ref(root, 'watermark', HTMLInputElement),
    watermarkRow: ref(root, 'watermark-row', HTMLElement),
    watermarkText: ref(root, 'watermark-text', HTMLInputElement),
    watermarkPosition: ref(root, 'watermark-position', HTMLSelectElement),
    watermarkStrength: ref(root, 'watermark-strength', HTMLSelectElement),
    watermarkHint: ref(root, 'watermark-hint', HTMLElement),
    margins: ref(root, 'margins', HTMLElement),
    marginMode: ref(root, 'margin-mode', HTMLSelectElement),
    marginRow: ref(root, 'margin-row', HTMLElement),
    marginAllField: ref(root, 'margin-all-field', HTMLElement),
    marginAll: ref(root, 'margin-all', HTMLInputElement),
    marginEach: ref(root, 'margin-each', HTMLInputElement),
    marginSides: ref(root, 'margin-sides', HTMLElement),
    marginHint: ref(root, 'margin-hint', HTMLElement),
    protect: ref(root, 'protect', HTMLInputElement),
    passwordRow: ref(root, 'password-row', HTMLElement),
    password: ref(root, 'password', HTMLInputElement),
    showPassword: ref(root, 'show-password', HTMLInputElement),
    passwordHint: ref(root, 'password-hint', HTMLElement),
    unrestrictRow: ref(root, 'unrestrict-row', HTMLElement),
    unrestrict: ref(root, 'unrestrict', HTMLInputElement),
    filename: ref(root, 'filename', HTMLInputElement),
    title: ref(root, 'title', HTMLInputElement),
    author: ref(root, 'author', HTMLInputElement),
    merge: ref(root, 'merge', HTMLButtonElement),
    status: ref(root, 'status', HTMLElement),
    report: ref(root, 'report', HTMLElement),
    reportList: ref(root, 'report-list', HTMLElement),
    progressRow: ref(root, 'progress-row', HTMLElement),
    progress: ref(root, 'progress', HTMLProgressElement),
    cancel: ref(root, 'cancel', HTMLButtonElement),
    announce: ref(root, 'announce', HTMLElement),
    template: ref(root, 'item-template', HTMLTemplateElement),
  };
  // Hidden in the markup so that, without JavaScript, only the <noscript> message shows.
  el.dropzone.hidden = false;
  const rows = new Map<string, HTMLLIElement>();
  const grids = new Map<string, PageGrid>();
  /** The items from the last render, for events that need more than an id. */
  const latest = new Map<string, MergeItem>();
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
    handlers.onMerge(el.filename.value, el.title.value, el.author.value);
  };
  let outputNow: OutputMode = 'merge';
  /** The title defaults to the file name; split parts get no title unless one is typed. */
  const updateTitlePlaceholder = () => {
    const name = el.filename.value.trim() || el.filename.placeholder;
    el.title.placeholder = outputNow !== 'merge' ? '' : name.replace(/\.(pdf|zip)$/i, '');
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
    const { mode, ranges, keepOrder } = pageFields(row);
    if (!isPageMode(mode.value)) return;
    handlers.onPages(id, { mode: mode.value, text: ranges.value, keepOrder: keepOrder.checked });
  };

  const onSplitEdit = (_event: Event, field: HTMLElement) => {
    const row = field.closest<HTMLElement>('[data-id]');
    const id = row?.dataset['id'];
    const split = row ? readSplitFields(row) : null;
    if (id && split) handlers.onSplit(id, split);
  };
  /** The signature or stamp fields, loaded when the first image is chosen. */
  let stampUi: StampUi | undefined;
  const loadStampUi = async () => {
    const { createStampUi } = await import('./stamp-fields');
    stampUi ??= createStampUi(el.list, handlers);
    return stampUi;
  };
  /** Until an image is chosen, a card shows only the "Add" button. */
  const syncStampAdd = (row: HTMLElement, item: MergeItem, shown: boolean, disabled: boolean) => {
    slot(row, 'stamp').hidden = !shown || item.status !== 'ready';
    const file = ref(row, 'stamp-file', HTMLInputElement);
    file.disabled = disabled;
    file.setAttribute('aria-label', `Add a signature or stamp: ${item.file.name}`);
  };
  const onOutputChange = (event: Event) => {
    const { value } = event.target as HTMLInputElement;
    if (isOutputMode(value)) handlers.onOutput(value);
  };
  const onImageFormatChange = () => {
    const format = el.imageFormat.value;
    if (isImageFormat(format)) handlers.onImageFormat(format);
  };
  const onImageDpiChange = () => {
    const dpi = Number(el.imageDpi.value);
    if (isImageDpi(dpi)) handlers.onImageDpi(dpi);
  };

  const onViewChange = (event: Event) => {
    const { value } = event.target as HTMLInputElement;
    if (value === 'cards' || value === 'table') handlers.onView(value);
  };

  const onPageSizeChange = () => {
    const size = el.pageSize.value;
    handlers.onPageSize(isPageSize(size) ? size : null);
  };
  const onNumbersChange = () => {
    const at = el.numbersAt.value;
    handlers.onPageNumbers(el.numbers.checked && isPageNumberPosition(at) ? at : null);
  };
  const onShrinkChange = () => {
    const level = el.shrinkLevel.value;
    handlers.onShrink(el.shrink.checked && isShrinkLevel(level) ? level : null);
  };

  const onKeepSharpChange = () => handlers.onKeepSharp(el.keepSharp.checked);
  const onFlattenChange = () => handlers.onFlatten(el.flatten.checked);
  const onWatermarkChange = () => {
    const position = el.watermarkPosition.value;
    const strength = el.watermarkStrength.value;
    handlers.onWatermark({
      watermark: el.watermark.checked,
      watermarkText: el.watermarkText.value,
      ...(isWatermarkPosition(position) && { watermarkPosition: position }),
      ...(isWatermarkStrength(strength) && { watermarkStrength: strength }),
    });
  };
  const onWatermarkTick = () => {
    // The field shows up in the same render; the next thing to do is type the text.
    if (el.watermark.checked && el.watermarkText.value === '') el.watermarkText.focus();
  };
  const watermarkFields = [
    el.watermark,
    el.watermarkText,
    el.watermarkPosition,
    el.watermarkStrength,
  ] as const;
  const marginInputs = SIDES.map((side) => ref(root, `margin-${side}`, HTMLInputElement));
  const marginFields = [el.marginMode, el.marginAll, el.marginEach, ...marginInputs] as const;
  const onMarginsChange = () => {
    const mode = el.marginMode.value;
    handlers.onMargins({
      mode: isMarginMode(mode) ? mode : null,
      all: el.marginAll.value,
      each: el.marginEach.checked,
      sides: Object.fromEntries(SIDES.map((side, i) => [side, marginInputs[i]?.value ?? ''])),
    });
  };
  const onProtectChange = () => {
    handlers.onProtect(el.protect.checked);
    // The field shows up in the same render; the next thing to do is type the password.
    if (el.protect.checked) el.password.focus();
  };
  const onPasswordInput = () => handlers.onPassword(el.password.value);
  const onUnrestrict = () => handlers.onRemoveRestrictions(el.unrestrict.checked);
  const onShowPassword = () => {
    el.password.type = el.showPassword.checked ? 'text' : 'password';
  };

  el.input.addEventListener('change', onInputChange);
  el.output.addEventListener('change', onOutputChange);
  el.imageFormat.addEventListener('change', onImageFormatChange);
  el.imageDpi.addEventListener('change', onImageDpiChange);
  el.view.addEventListener('change', onViewChange);
  el.shrink.addEventListener('change', onShrinkChange);
  el.pageSize.addEventListener('change', onPageSizeChange);
  el.numbers.addEventListener('change', onNumbersChange);
  el.numbersAt.addEventListener('change', onNumbersChange);
  el.shrinkLevel.addEventListener('change', onShrinkChange);
  el.flatten.addEventListener('change', onFlattenChange);
  for (const field of watermarkFields) field.addEventListener('change', onWatermarkChange);
  el.watermarkText.addEventListener('input', onWatermarkChange);
  el.watermark.addEventListener('change', onWatermarkTick);
  el.margins.addEventListener('input', onMarginsChange);
  el.keepSharp.addEventListener('change', onKeepSharpChange);
  el.protect.addEventListener('change', onProtectChange);
  el.password.addEventListener('input', onPasswordInput);
  el.showPassword.addEventListener('change', onShowPassword);
  el.unrestrict.addEventListener('change', onUnrestrict);
  el.form.addEventListener('submit', onSubmit);
  el.filename.addEventListener('input', updateTitlePlaceholder);
  el.cancel.addEventListener('click', onCancel);
  el.clear.addEventListener('click', onClear);
  const cleanups = [
    // The whole page takes drops; while merging they're swallowed rather than queued.
    bindDropzone(document.documentElement, {
      activeClass: 'is-dragging-files',
      onFiles: (files) => {
        if (!el.input.disabled) handlers.onAdd(files);
      },
    }),
    delegate(el.list, 'click', 'button[data-action]', (_event, button) => {
      const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const action = button.dataset['action'];
      if (!id || !isAction(action)) return;
      if (action === 'remove') handlers.onRemove(id);
      else if (action === 'duplicate') handlers.onDuplicate(id);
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
    delegate(el.list, 'click', 'button[data-ref="show-pages"]', (_event, button) => {
      const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const item = id === undefined ? undefined : latest.get(id);
      if (!id || item?.status !== 'ready') return;
      grids.get(id)?.toggle(item.info.pageCount);
      updatePages(button.closest('li') ?? button, item, false, outputNow);
    }),
    delegate(el.list, 'click', 'button[data-ref="leave-out-blank"]', (_event, button) => {
      const row = button.closest<HTMLElement>('[data-id]');
      const id = row?.dataset['id'];
      if (!id) return;
      handlers.onLeaveOutBlank(id);
      // The button goes away with its notice; keep keyboard users on the page selection.
      row?.querySelector<HTMLElement>('[data-ref="ranges"]:not([hidden])')?.focus();
    }),
    delegate(el.list, 'click', 'button[data-ref="rotate"]', (_event, button) => {
      const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const page = Number(button.closest<HTMLElement>('[data-page]')?.dataset['page']);
      if (id && page) handlers.onRotate(id, page);
    }),
    delegate(el.list, 'change', 'input[data-ref="tile"]', (_event, box) => {
      const id = box.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const page = Number(box.closest<HTMLElement>('[data-page]')?.dataset['page']);
      const item = id === undefined ? undefined : latest.get(id);
      if (!id || item?.status !== 'ready' || !(box instanceof HTMLInputElement)) return;
      handlers.onPages(id, togglePage(item.pages, item.info.pageCount, page, box.checked));
    }),
    delegate(el.list, 'change', 'select[data-ref="mode"]', onPagesEdit),
    delegate(el.list, 'input', 'input[data-ref="ranges"]', onPagesEdit),
    delegate(el.list, 'change', 'input[data-ref="keep-order"]', onPagesEdit),
    delegate(el.list, 'change', 'select[data-ref="fit"]', (_event, select) => {
      const id = select.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const { value } = select as HTMLSelectElement;
      if (id && (value === 'a4' || value === 'image')) handlers.onImageFit(id, value);
    }),
    delegate(el.list, 'change', 'input[data-ref="ocr"]', (_event, box) => {
      const id = box.closest<HTMLElement>('[data-id]')?.dataset['id'];
      if (id && box instanceof HTMLInputElement) handlers.onOcr(id, box.checked);
    }),
    delegate(el.list, 'change', 'select[data-ref="ocr-language"]', (_event, select) => {
      const id = select.closest<HTMLElement>('[data-id]')?.dataset['id'];
      const { value } = select as HTMLSelectElement;
      if (id && (value === 'eng' || value === 'pol')) handlers.onOcrLanguage(id, value);
    }),
    delegate(el.list, 'change', 'input[data-ref="stamp-file"]', (_event, input) => {
      const row = input.closest<HTMLElement>('[data-id]');
      const id = row?.dataset['id'];
      const image = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
      if (input instanceof HTMLInputElement) input.value = ''; // allow choosing the same image again
      if (!row || !id || !image) return;
      void loadStampUi().then(async (ui) => {
        const problem = await handlers.onStampFile(id, image);
        if (problem) ui.problem(row, problem);
        // The fields replace the "Add" button; keep keyboard users in the same place.
        else ref(row, 'stamp-remove', HTMLButtonElement).focus();
      });
    }),
    delegate(el.list, 'change', 'select[data-ref="split-mode"]', onSplitEdit),
    delegate(el.list, 'input', 'input[data-ref="split-every"]', onSplitEdit),
    delegate(el.list, 'input', 'input[data-ref="split-ranges"]', onSplitEdit),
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
    initSplitFields(row, id);
    const grid = slot(row, 'page-grid');
    grid.id = `page-grid-${id}`;
    ref(row, 'show-pages', HTMLButtonElement).setAttribute('aria-controls', grid.id);
    grids.set(
      id,
      createPageGrid(row, {
        requestPage: (page) => handlers.onPageImage(id, page),
        onClose: () => handlers.onPagesHidden(id),
      }),
    );
    return row;
  };

  const updatePages = (
    row: HTMLElement,
    item: MergeItem,
    disabled: boolean,
    output: OutputMode,
  ) => {
    if (item.status !== 'ready') return;
    const rotations = item.rotations ?? {};
    grids
      .get(item.id)
      ?.sync(
        { name: item.file.name, pageCount: item.info.pageCount, selection: item.pages, rotations },
        disabled,
      );
    const thumb = row.querySelector('canvas[data-slot="thumb"]');
    const first = item.info.firstPage;
    // Give the placeholder the page's shape now, so drawing the thumbnail doesn't move the card.
    if (
      thumb instanceof HTMLCanvasElement &&
      thumb.dataset['thumb'] === undefined &&
      first &&
      first.width > 0
    ) {
      thumb.height = Math.max(1, Math.round((thumb.width * first.height) / first.width));
    }
    const turn = rotations[1] ?? 0;
    if (thumb instanceof HTMLCanvasElement && thumb.dataset['turn'] !== String(turn)) {
      turnImage(thumb, turn, true);
    }
    const fit = ref(row, 'fit', HTMLSelectElement);
    fit.hidden = !item.converted;
    fit.value = item.fit ?? 'a4';
    fit.disabled = disabled;
    fit.setAttribute('aria-label', `Page size: ${item.file.name}`);

    const ocrRow = slot(row, 'ocr');
    // Saved images are pictures of the pages: there is no text layer to add.
    // A text file needs text on the page, so every file may read its pictures.
    ocrRow.hidden =
      output === 'images' ||
      output === 'compare' ||
      (output !== 'text' && !looksScanned(item.info));
    const ocr = ref(row, 'ocr', HTMLInputElement);
    ocr.checked = item.ocr !== undefined;
    ocr.disabled = disabled;
    ocr.setAttribute('aria-label', `Make the text searchable: ${item.file.name}`);
    const language = ref(row, 'ocr-language', HTMLSelectElement);
    language.hidden = item.ocr === undefined;
    if (item.ocr) language.value = item.ocr;
    language.disabled = disabled;
    language.setAttribute('aria-label', `Language of the text: ${item.file.name}`);

    const { mode, ranges, keepOrder } = pageFields(row);
    // Only write values that differ, so the caret doesn't jump while the user types.
    if (mode.value !== item.pages.mode) mode.value = item.pages.mode;
    if (ranges.value !== item.pages.text) ranges.value = item.pages.text;
    ranges.hidden = item.pages.mode === 'all';
    slot(row, 'keep-order').hidden = item.pages.mode !== 'only';
    keepOrder.checked = item.pages.keepOrder === true;
    keepOrder.setAttribute('aria-label', `Keep the order I type: ${item.file.name}`);
    mode.disabled = disabled;
    ranges.disabled = disabled;
    keepOrder.disabled = disabled;
    mode.setAttribute('aria-label', `Pages to use: ${item.file.name}`);
    ranges.setAttribute('aria-label', `Page numbers: ${item.file.name}`);

    const pages = itemPages(item);
    const hint = slot(row, 'pages-hint');
    hint.textContent = pages.ok ? pages.hint : pages.message;
    hint.dataset['tone'] = pages.ok ? 'info' : pages.tone;
    ranges.setAttribute('aria-invalid', String(!pages.ok && pages.tone === 'error'));

    const blank = blankStillIn(item);
    slot(row, 'blank').hidden = blank.length === 0;
    slot(row, 'blank-text').textContent = describeBlank(blank) ?? '';
    const leaveOut = ref(row, 'leave-out-blank', HTMLButtonElement);
    leaveOut.disabled = disabled;
    leaveOut.setAttribute('aria-label', `Leave them out: ${item.file.name}`);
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
    output: OutputMode,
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
    updatePages(row, item, disabled, output);
    syncSplitFields(row, item, output === 'split', disabled);
    const stamps = output === 'merge' || output === 'split';
    if (stampUi) stampUi.sync(row, item, stamps, disabled);
    else syncStampAdd(row, item, stamps, disabled);
    updateUnlock(row, item, disabled);

    for (const button of row.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
      const action = button.dataset['action'];
      if (action === 'up') button.disabled = index === 0;
      if (action === 'down') button.disabled = index === count - 1;
      if (action === 'drag') button.hidden = count < 2;
      if (action === 'duplicate') button.disabled = disabled || item.status !== 'ready';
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

  const renderList = (items: readonly MergeItem[], disabled: boolean, output: OutputMode) => {
    const focus = captureFocus();
    const seen = new Set<string>();
    latest.clear();
    items.forEach((item, index) => {
      seen.add(item.id);
      latest.set(item.id, item);
      let row = rows.get(item.id);
      if (!row) {
        row = createRow(item.id);
        rows.set(item.id, row);
      }
      updateRow(row, item, index, items.length, disabled, output);
      if (el.list.children[index] !== row)
        el.list.insertBefore(row, el.list.children[index] ?? null);
    });
    for (const [id, row] of rows) {
      if (seen.has(id)) continue;
      grids.get(id)?.close();
      grids.delete(id);
      stampUi?.forget(id);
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
    // How long a download takes is unknown: a bar without a value moves to say it's working.
    if (progress?.stage === 'ocr-setup') el.progress.removeAttribute('value');
    // One step per source plus one for saving.
    else el.progress.value = progress ? progress.done / (progress.total + 1) : 0;
  };

  /** The report shown last, so a render without changes leaves the list alone. */
  let shownReport: PdfReport | undefined;
  const renderReport = (state: MergeState) => {
    const report = state.phase.kind === 'done' ? state.phase.report : undefined;
    el.report.hidden = !report;
    if (!report || report === shownReport) return;
    shownReport = report;
    void import('./report-view').then(({ showReport }) => showReport(el.reportList, report));
  };

  const mergeLabel = (state: MergeState, ready: number): string => {
    if (state.output === 'split') return 'Save ZIP';
    if (state.output === 'compare') return 'Save report';
    if (state.output === 'text') return 'Save text';
    if (state.output === 'images')
      return outputExtension(state) === 'zip' ? 'Save images' : 'Save image';
    return ready === 1 ? 'Save PDF' : 'Merge PDFs';
  };

  const statusText = (state: MergeState): string => {
    const ready = readyItems(state).length;
    switch (state.phase.kind) {
      case 'merging': {
        const { progress } = state.phase;
        if (progress?.stage === 'ocr-setup') {
          return 'Getting the text reader ready (about 4 MB the first time)…';
        }
        if (progress?.stage === 'ocr') {
          return `Reading the text of “${progress.name}”, page ${progress.done + 1} of ${progress.total}…`;
        }
        if (state.output === 'text') {
          return `Reading the text of file ${(progress?.done ?? 0) + 1} of ${progress?.total ?? 1}…`;
        }
        if (state.output === 'compare') {
          if (progress?.stage === 'saving') return 'Saving the report…';
          return `Drawing page ${(progress?.done ?? 0) + 1} of ${progress?.total ?? 1} for the report…`;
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
        if (state.output === 'compare') return compareStatus(state);
        if (state.output !== 'merge') return '';
        if (ready === 1) return 'Pick the pages you want to keep, or add more PDFs to merge.';
        return '';
      }
    }
  };

  return {
    render(state) {
      const merging = state.phase.kind === 'merging';
      el.panel.hidden = state.items.length === 0;
      const splitting = state.output === 'split';
      const images = state.output === 'images';
      renderList(state.items, merging, state.output);
      for (const item of state.items) {
        const row = rows.get(item.id);
        if (row) syncCompareCells(row, item, state);
      }

      const ready = readyItems(state).length;
      const counts = [pluralize(ready, 'file'), pluralize(totalPages(state), 'page')];
      if (splitting) counts.push(pluralize(totalParts(state), 'new PDF'));
      const estimate = estimateSize(state);
      // The estimate is for a PDF; drawn images can be much bigger or smaller.
      const size =
        state.output === 'merge' || state.output === 'split' ? estimateText(estimate) : null;
      if (size) counts.push(size);
      el.summary.textContent = counts.join(' · ');
      el.merge.textContent = mergeLabel(state, ready);
      el.filename.placeholder = `${defaultName(state)}.${outputExtension(state)}`;
      el.imageOptions.hidden = !images;
      el.pdfOptions.hidden = images || state.output === 'compare' || state.output === 'text';
      el.listBox.dataset['output'] = state.output;
      el.imageFormat.value = state.imageFormat;
      el.imageFormat.disabled = merging;
      el.imageDpi.value = String(state.imageDpi);
      el.imageDpi.disabled = merging;
      outputNow = state.output;
      updateTitlePlaceholder();
      el.shrink.checked = state.shrink !== null;
      el.shrink.disabled = merging;
      el.shrinkLevel.hidden = state.shrink === null;
      const advice = shrinkAdvice(estimate);
      // The built page squeezes out the space between this and the sentence after it.
      el.shrinkAdvice.textContent = advice ? `${advice} ` : '';
      el.shrinkHint.hidden = advice === null && state.shrink === null;
      el.shrinkLevel.disabled = merging;
      el.keepSharpRow.hidden = state.shrink === null;
      el.keepSharp.checked = state.keepSharp;
      el.keepSharp.disabled = merging;
      if (state.shrink) el.shrinkLevel.value = state.shrink;
      el.pageSize.value = state.pageSize ?? '';
      el.pageSize.disabled = merging;
      const sizeHint =
        state.pageSize === null
          ? pageSizeHint(readyItems(state).map((i) => i.info.pageSizes))
          : null;
      el.pageSizeHint.hidden = sizeHint === null;
      el.pageSizeHint.textContent = sizeHint ?? '';
      el.numbers.checked = state.pageNumbers !== null;
      el.numbers.disabled = merging;
      el.numbersAt.hidden = state.pageNumbers === null;
      el.numbersAt.disabled = merging;
      if (state.pageNumbers) el.numbersAt.value = state.pageNumbers;
      el.watermark.checked = state.watermark;
      el.watermarkRow.hidden = !state.watermark;
      // Writing the same value back would move the caret while typing.
      if (el.watermarkText.value !== state.watermarkText) {
        el.watermarkText.value = state.watermarkText;
      }
      el.watermarkPosition.value = state.watermarkPosition;
      el.watermarkStrength.value = state.watermarkStrength;
      for (const field of watermarkFields) field.disabled = merging;
      el.watermarkHint.hidden = !state.watermark;
      el.watermarkHint.textContent =
        state.watermarkText.trim() === ''
          ? 'Type the text to put on every page.'
          : 'It marks the pages but doesn’t protect them: a PDF editor can remove it.';
      const { margins } = state;
      el.marginMode.value = margins.mode ?? '';
      el.marginRow.hidden = margins.mode === null;
      el.marginSides.hidden = margins.mode === null || !margins.each;
      el.marginAllField.hidden = margins.each;
      el.marginEach.checked = margins.each;
      // Writing the same value back would move the caret while typing.
      const typed = [margins.all, ...SIDES.map((side) => margins.sides[side])];
      [el.marginAll, ...marginInputs].forEach((input, i) => {
        if (input.value !== typed[i]) input.value = typed[i] ?? '';
      });
      for (const field of marginFields) field.disabled = merging;
      const marginError = marginsProblem(state);
      el.marginHint.hidden = margins.mode === null;
      el.marginHint.textContent = marginError ?? (margins.mode ? marginHint(margins.mode) : '');
      el.marginHint.dataset['tone'] = marginError ? 'error' : 'info';
      for (const input of [el.marginAll, ...marginInputs]) {
        input.setAttribute('aria-invalid', String(marginError !== undefined));
      }
      el.flatten.checked = state.flatten;
      el.flatten.disabled = merging;
      el.protect.checked = state.protect;
      el.protect.disabled = merging;
      el.passwordRow.hidden = !state.protect;
      el.password.disabled = merging;
      el.showPassword.disabled = merging;
      // Writing the same value back would move the caret while typing.
      if (el.password.value !== state.password) el.password.value = state.password;
      el.passwordHint.hidden = !state.protect;
      el.passwordHint.textContent = passwordHint(state.password, splitting);
      el.unrestrictRow.hidden = !hasRestrictions(state);
      el.unrestrict.checked = state.removeRestrictions;
      el.unrestrict.disabled = merging;
      for (const radio of el.output.querySelectorAll('input')) {
        radio.checked = radio.value === state.output;
        radio.disabled = merging;
      }
      el.listBox.dataset['view'] = state.view;
      for (const radio of el.view.querySelectorAll('input')) {
        radio.checked = radio.value === state.view;
      }
      el.merge.disabled = !canMerge(state);
      el.merge.setAttribute('aria-busy', String(merging));
      el.clear.disabled = merging;
      el.input.disabled = merging;
      el.status.textContent = statusText(state);
      renderReport(state);
      renderProgress(state.phase);
      el.status.dataset['tone'] = state.phase.kind === 'failed' ? 'error' : 'info';
    },
    showThumbnail(id, bitmap) {
      const canvas = rows.get(id)?.querySelector('canvas[data-slot="thumb"]');
      const shown = canvas instanceof HTMLCanvasElement && bitmap && drawBitmap(canvas, bitmap);
      if (!shown) bitmap?.close();
      if (canvas instanceof HTMLElement) canvas.dataset['thumb'] = shown ? 'done' : 'failed';
      // The shrink factor depends on the page's shape, known only once it's drawn.
      if (shown) turnImage(canvas, Number(canvas.dataset['turn'] ?? 0), true);
    },
    destroy() {
      el.input.removeEventListener('change', onInputChange);
      el.output.removeEventListener('change', onOutputChange);
      el.imageFormat.removeEventListener('change', onImageFormatChange);
      el.imageDpi.removeEventListener('change', onImageDpiChange);
      el.view.removeEventListener('change', onViewChange);
      el.shrink.removeEventListener('change', onShrinkChange);
      el.pageSize.removeEventListener('change', onPageSizeChange);
      el.numbers.removeEventListener('change', onNumbersChange);
      el.numbersAt.removeEventListener('change', onNumbersChange);
      el.shrinkLevel.removeEventListener('change', onShrinkChange);
      el.flatten.removeEventListener('change', onFlattenChange);
      for (const field of watermarkFields) field.removeEventListener('change', onWatermarkChange);
      el.watermarkText.removeEventListener('input', onWatermarkChange);
      el.watermark.removeEventListener('change', onWatermarkTick);
      el.margins.removeEventListener('input', onMarginsChange);
      el.keepSharp.removeEventListener('change', onKeepSharpChange);
      el.protect.removeEventListener('change', onProtectChange);
      el.password.removeEventListener('input', onPasswordInput);
      el.showPassword.removeEventListener('change', onShowPassword);
      el.unrestrict.removeEventListener('change', onUnrestrict);
      el.form.removeEventListener('submit', onSubmit);
      el.filename.removeEventListener('input', updateTitlePlaceholder);
      el.cancel.removeEventListener('click', onCancel);
      el.clear.removeEventListener('click', onClear);
      cleanups.forEach((cleanup) => cleanup());
      stampUi?.destroy();
    },
  };
}
