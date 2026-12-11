/** Pure state and transitions for the merge tool. No DOM, no I/O — fully unit-testable. */
import type {
  ImageCompression,
  ImageFit,
  Margins,
  MergeProgress,
  PageNumberPosition,
  PageSize,
  PdfInfo,
  PdfReport,
  Rotation,
  SanitizeReport,
  Watermark,
  WatermarkPosition,
  WatermarkStrength,
} from '@lib/pdf';
import type { OcrLanguage } from '@lib/ocr';
import { BLANK, stripExtension } from '@shared';
import { stampTarget, type StampSettings, type StampTarget } from './stamp';
import { NO_MARGINS, resolveMargins, type MarginSettings } from './margins';
import { comparisonKey, type Comparison } from './compare';
import {
  includedPages,
  resolvePages,
  togglePage,
  type PageSelection,
  type ResolvedPages,
} from './pages';
import { EVERY_PAGE, resolveParts, type ResolvedParts, type SplitSelection } from './split';

export type ItemStatus =
  | { readonly status: 'checking' }
  | {
      readonly status: 'ready';
      readonly info: PdfInfo;
      /** For an image: the one-page PDF made from it, used wherever the PDF is read. */
      readonly converted?: Blob | undefined;
      /** Pages (1-based) that look blank, once the renderer has checked them. */
      readonly blank?: readonly number[] | undefined;
    }
  | { readonly status: 'error'; readonly error: string }
  /** Encrypted; waiting for a password. `error` is set after a wrong one. */
  | { readonly status: 'locked'; readonly error: string | null };

export type MergeItem = {
  readonly id: string;
  readonly file: File;
  readonly pages: PageSelection;
  /** The password that opened this file, kept in memory only to read it again for merging. */
  readonly password?: string | undefined;
  /** Extra clockwise turn per 1-based page; pages left as they are aren't listed. */
  readonly rotations?: Readonly<Record<number, Rotation>> | undefined;
  /** How to cut the file when saving separate PDFs; every page on its own when unset. */
  readonly split?: SplitSelection | undefined;
  /** For an image: how it sits on its page; A4 with margins when unset. */
  readonly fit?: ImageFit | undefined;
  /** Read the text of its pages (OCR) in this language before saving; off when unset. */
  readonly ocr?: OcrLanguage | undefined;
  /** A signature or stamp image to lay on some of its pages; none when unset. */
  readonly stamp?: StampSettings | undefined;
} & ItemStatus;

/** One PDF from all files, separate PDFs packed in a ZIP, or the pages saved as images. */
export type OutputMode = 'merge' | 'split' | 'images' | 'compare' | 'text';

export const isOutputMode = (value: string): value is OutputMode =>
  value === 'merge' ||
  value === 'split' ||
  value === 'images' ||
  value === 'compare' ||
  value === 'text';

/** Modes that save PDFs, where the PDF options (margins, stamps, password…) apply. */
const savesPdf = (state: MergeState): boolean =>
  state.output === 'merge' || state.output === 'split';

/** File type of pages saved as images. */
export type ImageFormat = 'jpeg' | 'png';

/** Resolutions offered for pages saved as images. */
export type ImageDpi = 72 | 150 | 300;

export const isImageFormat = (value: string): value is ImageFormat =>
  value === 'jpeg' || value === 'png';

export const isImageDpi = (value: number): value is ImageDpi =>
  value === 72 || value === 150 || value === 300;

/** File extension for an image format. */
const imageExtension = (format: ImageFormat): string => (format === 'jpeg' ? 'jpg' : 'png');

/** How the file list is shown: a card per file, or a row per file in a table. */
export type ListView = 'cards' | 'table';

/** How hard "Make it smaller" squeezes images. */
export type ShrinkLevel = 'screen' | 'smallest';

export const SHRINK: Readonly<Record<ShrinkLevel, ImageCompression>> = {
  screen: { quality: 0.7, dpi: 150 },
  smallest: { quality: 0.5, dpi: 100 },
};

export const isShrinkLevel = (value: string): value is ShrinkLevel =>
  value === 'screen' || value === 'smallest';

export const isPageSize = (value: string): value is PageSize =>
  value === 'a4' || value === 'letter';

export const isWatermarkPosition = (value: string): value is WatermarkPosition =>
  value === 'diagonal' || value === 'bottom';

export const isWatermarkStrength = (value: string): value is WatermarkStrength =>
  value === 'light' || value === 'medium' || value === 'strong';

export const isPageNumberPosition = (value: string): value is PageNumberPosition =>
  value === 'bottom-center' || value === 'bottom-right' || value === 'top-right';

/** Reading the text of page `done + 1` of the `total` pages to read in file `name`. */
/** Loading the text reader for file `name`: the first time, a download of a few megabytes. */
export interface OcrSetup {
  readonly stage: 'ocr-setup';
  readonly name: string;
}

export interface OcrProgress {
  readonly stage: 'ocr';
  readonly name: string;
  readonly done: number;
  readonly total: number;
}

export type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'merging'; readonly progress?: MergeProgress | OcrProgress | OcrSetup }
  | {
      readonly kind: 'done';
      readonly filename: string;
      readonly removed?: SanitizeReport;
      /** Bytes in and out, shown when the user asked for a smaller file. */
      readonly sizes?: { readonly before: number; readonly after: number } | undefined;
      /** The saved file (or every file in the ZIP) needs the password to open. */
      readonly locked?: boolean;
      /** It kept limits on printing, copying… from files that had them. */
      readonly restricted?: boolean;
      /** Names of digitally signed sources: their signatures don't carry over. */
      readonly signed?: readonly string[];
      /** One more sentence from the mode that saved, such as pages a text file found empty. */
      readonly note?: string | null;
      /** What the saved PDF holds, read back after saving; a ZIP gets none. */
      readonly report?: PdfReport;
    }
  | { readonly kind: 'canceled' }
  | { readonly kind: 'failed'; readonly message: string };

export interface MergeState {
  readonly items: readonly MergeItem[];
  readonly output: OutputMode;
  readonly view: ListView;
  /** "Make it smaller": off when null. */
  readonly shrink: ShrinkLevel | null;
  /** "Keep diagrams and screenshots sharp": images with few colors stay lossless. */
  readonly keepSharp: boolean;
  /** "Page size": every page fitted to this paper, or kept as is when null. */
  readonly pageSize: PageSize | null;
  /** "Add page numbers": off when null. */
  readonly pageNumbers: PageNumberPosition | null;
  /** "Margins": add a white margin or trim the edges, as typed. */
  readonly margins: MarginSettings;
  /** "Add a watermark" is ticked. */
  readonly watermark: boolean;
  /** The watermark's text, where it goes and how strong it is. */
  readonly watermarkText: string;
  readonly watermarkPosition: WatermarkPosition;
  readonly watermarkStrength: WatermarkStrength;
  /** "Flatten forms and notes": draw fields and annotations into the pages. */
  readonly flatten: boolean;
  /** "Protect with a password" is ticked. */
  readonly protect: boolean;
  /** The password typed for the result. Kept in memory only, and only until the page closes. */
  readonly password: string;
  /** "Remove the restrictions": leave out limits that files' owners set. */
  readonly removeRestrictions: boolean;
  /** "Pages as images": the file type. */
  readonly imageFormat: ImageFormat;
  /** "Pages as images": dots per inch of the drawn pages. */
  readonly imageDpi: ImageDpi;
  /** "Compare": each file's comparison with the first, by item id. */
  readonly comparisons: Readonly<Record<string, Comparison>>;
  readonly phase: Phase;
}

const IDLE: Phase = { kind: 'idle' };

export const initialState: MergeState = {
  items: [],
  output: 'merge',
  view: 'cards',
  shrink: null,
  keepSharp: true,
  pageSize: null,
  pageNumbers: null,
  margins: NO_MARGINS,
  watermark: false,
  watermarkText: '',
  watermarkPosition: 'diagonal',
  watermarkStrength: 'medium',
  flatten: false,
  protect: false,
  password: '',
  removeRestrictions: false,
  imageFormat: 'jpeg',
  imageDpi: 150,
  comparisons: {},
  phase: IDLE,
};

/** Any edit to the list invalidates a previous result or error message. */
const edited = (state: MergeState, items: readonly MergeItem[]): MergeState => ({
  ...state,
  items,
  phase: state.phase.kind === 'merging' ? state.phase : IDLE,
});

export function addItems(state: MergeState, items: readonly MergeItem[]): MergeState {
  return items.length === 0 ? state : edited(state, [...state.items, ...items]);
}

/** A copy of a file's card, with all its settings, right after it, under `copyId`. */
export function duplicateItem(state: MergeState, id: string, copyId: string): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const item = state.items[index];
  if (item?.status !== 'ready' || state.phase.kind === 'merging') return state;
  const items = state.items.slice();
  items.splice(index + 1, 0, { ...item, id: copyId });
  return edited(state, items);
}

export function setItemStatus(state: MergeState, id: string, next: ItemStatus): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (!current) return state;
  const items = state.items.slice();
  const { id: itemId, file, pages, password, rotations, split, fit, ocr, stamp } = current;
  items[index] = { id: itemId, file, pages, password, rotations, split, fit, ocr, stamp, ...next };
  return { ...state, items };
}

/** Record which pages of a ready item look blank. */
export function setBlankPages(state: MergeState, id: string, blank: readonly number[]): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  // A file that is all blank pages gets no offer: leaving them out would leave nothing.
  if (current?.status !== 'ready' || blank.length === 0 || blank.length >= current.info.pageCount)
    return state;
  const items = state.items.slice();
  items[index] = { ...current, blank };
  return { ...state, items };
}

/** Blank-looking pages that the file's page selection still takes. */
export function blankStillIn(item: MergeItem): number[] {
  if (item.status !== 'ready' || !item.blank) return [];
  const included = includedPages(item.pages, item.info.pageCount);
  return item.blank.filter((page) => included.has(page));
}

/** "Leave them out": take the blank-looking pages out of the file's page selection. */
export function leaveOutBlank(state: MergeState, id: string): MergeState {
  const item = state.items.find((candidate) => candidate.id === id);
  if (item?.status !== 'ready' || state.phase.kind === 'merging') return state;
  const pages = blankStillIn(item).reduce(
    (selection, page) => togglePage(selection, item.info.pageCount, page, false),
    item.pages,
  );
  return setPages(state, id, pages);
}

/** Try a password: the item goes back to checking with it. */
export function unlockItem(state: MergeState, id: string, password: string): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (current?.status !== 'locked') return state;
  const items = state.items.slice();
  const { id: itemId, file, pages, split } = current;
  items[index] = { id: itemId, file, pages, split, password, status: 'checking' };
  return edited(state, items);
}

export function removeItem(state: MergeState, id: string): MergeState {
  const items = state.items.filter((item) => item.id !== id);
  return items.length === state.items.length ? state : edited(state, items);
}

/** Move an item by `delta` positions (negative = up). Out-of-range moves are no-ops. */
export function moveItem(state: MergeState, id: string, delta: number): MergeState {
  const from = state.items.findIndex((item) => item.id === id);
  const to = from + delta;
  const item = state.items[from];
  if (!item || to < 0 || to >= state.items.length || delta === 0) return state;
  const items = state.items.slice();
  items.splice(from, 1);
  items.splice(to, 0, item);
  return edited(state, items);
}

export function setPages(state: MergeState, id: string, pages: PageSelection): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  const same =
    current?.pages.mode === pages.mode &&
    current.pages.text === pages.text &&
    (current.pages.keepOrder ?? false) === (pages.keepOrder ?? false);
  if (!current || same) return state;
  const items = state.items.slice();
  items[index] = { ...current, pages };
  return edited(state, items);
}

/** Turn one page (1-based) a further 90° clockwise; four turns bring it back. */
export function rotatePage(state: MergeState, id: string, page: number): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (!current) return state;
  const { [page]: turn = 0, ...others } = current.rotations ?? {};
  const next = ((turn + 90) % 360) as Rotation;
  const rotations = next === 0 ? others : { ...others, [page]: next };
  const items = state.items.slice();
  items[index] = { ...current, rotations };
  return edited(state, items);
}

export function setSplit(state: MergeState, id: string, split: SplitSelection): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  const before = current?.split ?? EVERY_PAGE;
  const same =
    before.mode === split.mode && before.every === split.every && before.ranges === split.ranges;
  if (!current || same) return state;
  const items = state.items.slice();
  items[index] = { ...current, split };
  return edited(state, items);
}

/** Change how an image sits on its page: it goes back to checking, to be converted again. */
export function setImageFit(state: MergeState, id: string, fit: ImageFit): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (current?.status !== 'ready' || !current.converted || (current.fit ?? 'a4') === fit) {
    return state;
  }
  const items = state.items.slice();
  const { id: itemId, file, pages, password, rotations, split, ocr, stamp } = current;
  items[index] = {
    id: itemId,
    file,
    pages,
    password,
    rotations,
    split,
    stamp,
    fit,
    ocr,
    status: 'checking',
  };
  return edited(state, items);
}

/** Turn text recognition on (in `language`) or off (null) for an item. */
export function setOcr(state: MergeState, id: string, language: OcrLanguage | null): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  const next = language ?? undefined;
  if (!current || current.ocr === next) return state;
  const items = state.items.slice();
  items[index] = { ...current, ocr: next };
  return edited(state, items);
}

/** Add, change (a patch of its settings) or remove (`null`) a file's signature or stamp. */
export function setStamp(
  state: MergeState,
  id: string,
  change: StampSettings | Partial<Omit<StampSettings, 'image'>> | null,
): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (!current || state.phase.kind === 'merging') return state;
  let stamp: StampSettings | undefined;
  if (change === null) stamp = undefined;
  else if ('image' in change) stamp = change;
  else if (current.stamp) stamp = { ...current.stamp, ...change };
  else return state;
  const before = current.stamp;
  const same =
    stamp === before ||
    (stamp &&
      before &&
      (Object.keys(stamp) as (keyof StampSettings)[]).every((key) => stamp[key] === before[key]));
  if (same) return state;
  const items = state.items.slice();
  items[index] = { ...current, stamp };
  return edited(state, items);
}

/** Where an item's signature or stamp goes, or undefined when it has none. */
export function itemStamp(item: ReadyItem): StampTarget | undefined {
  if (!item.stamp) return undefined;
  return stampTarget(item.stamp, filePages(item));
}

/** What to read for an item's PDF: the converted image, or the file itself. */
export const pdfBlob = (item: MergeItem): Blob =>
  (item.status === 'ready' && item.converted) || item.file;

export function setKeepSharp(state: MergeState, keepSharp: boolean): MergeState {
  if (state.keepSharp === keepSharp || state.phase.kind === 'merging') return state;
  return { ...state, keepSharp, phase: IDLE };
}

export function setShrink(state: MergeState, shrink: ShrinkLevel | null): MergeState {
  if (state.shrink === shrink || state.phase.kind === 'merging') return state;
  return { ...state, shrink, phase: IDLE };
}

export function setPageSize(state: MergeState, pageSize: PageSize | null): MergeState {
  if (state.pageSize === pageSize || state.phase.kind === 'merging') return state;
  return { ...state, pageSize, phase: IDLE };
}

export function setPageNumbers(
  state: MergeState,
  pageNumbers: PageNumberPosition | null,
): MergeState {
  if (state.pageNumbers === pageNumbers || state.phase.kind === 'merging') return state;
  return { ...state, pageNumbers, phase: IDLE };
}

/** Margin settings to change; `sides` merges with the sides already typed. */
export type MarginPatch = Partial<Omit<MarginSettings, 'sides'>> & {
  readonly sides?: Partial<MarginSettings['sides']>;
};

export function setMargins(state: MergeState, patch: MarginPatch): MergeState {
  if (state.phase.kind === 'merging') return state;
  const current = state.margins;
  const sides = { ...current.sides, ...patch.sides };
  const next = { ...current, ...patch, sides };
  const same =
    next.mode === current.mode &&
    next.all === current.all &&
    next.each === current.each &&
    (Object.keys(sides) as (keyof typeof sides)[]).every(
      (side) => sides[side] === current.sides[side],
    );
  return same ? state : { ...state, margins: next, phase: IDLE };
}

/** The margins for the result; undefined when off, or in images mode, where they don't apply. */
export function outputMargins(state: MergeState): Margins | undefined {
  const resolved = resolveMargins(state.margins);
  return savesPdf(state) && resolved.ok ? resolved.margins : undefined;
}

/** Why the typed margins can't be used, or undefined. */
export function marginsProblem(state: MergeState): string | undefined {
  const resolved = resolveMargins(state.margins);
  return !savesPdf(state) || resolved.ok ? undefined : resolved.message;
}

/** Watermark settings to change; `watermark` ticks or unticks it. */
export type WatermarkPatch = Partial<
  Pick<MergeState, 'watermark' | 'watermarkText' | 'watermarkPosition' | 'watermarkStrength'>
>;

export function setWatermark(state: MergeState, patch: WatermarkPatch): MergeState {
  if (state.phase.kind === 'merging') return state;
  const changed = (Object.keys(patch) as (keyof typeof patch)[]).some(
    (key) => patch[key] !== state[key],
  );
  return changed ? { ...state, ...patch, phase: IDLE } : state;
}

/** The watermark to lay over the result, or undefined. Empty text leaves it off. */
export function outputWatermark(state: MergeState): Watermark | undefined {
  const text = state.watermarkText.trim();
  if (!state.watermark || text === '') return undefined;
  return { text, position: state.watermarkPosition, strength: state.watermarkStrength };
}

export function setFlatten(state: MergeState, flatten: boolean): MergeState {
  if (state.flatten === flatten || state.phase.kind === 'merging') return state;
  return { ...state, flatten, phase: IDLE };
}

export function setProtect(state: MergeState, protect: boolean): MergeState {
  if (state.protect === protect || state.phase.kind === 'merging') return state;
  return { ...state, protect, phase: IDLE };
}

export function setPassword(state: MergeState, password: string): MergeState {
  if (state.password === password || state.phase.kind === 'merging') return state;
  return { ...state, password, phase: IDLE };
}

export function setRemoveRestrictions(state: MergeState, remove: boolean): MergeState {
  if (state.removeRestrictions === remove || state.phase.kind === 'merging') return state;
  return { ...state, removeRestrictions: remove, phase: IDLE };
}

/** Some file to save carries limits from its owner (printing, copying…). */
export const hasRestrictions = (state: MergeState): boolean =>
  readyItems(state).some((item) => item.info.restrictions !== null);

/** The result will carry those limits: there are some, and they weren't removed. */
export const keepsRestrictions = (state: MergeState): boolean =>
  hasRestrictions(state) && !state.removeRestrictions;

/**
 * The password to encrypt the result with, or undefined. An empty password leaves the file
 * unprotected rather than blocking the save: the option reads as off until something is typed.
 */
export const outputPassword = (state: MergeState): string | undefined =>
  state.protect && state.password !== '' ? state.password : undefined;

export function setOutput(state: MergeState, output: OutputMode): MergeState {
  if (state.output === output || state.phase.kind === 'merging') return state;
  // Files compared side by side read best as rows.
  return { ...state, output, phase: IDLE, ...(output === 'compare' && { view: 'table' }) };
}

export function setImageFormat(state: MergeState, imageFormat: ImageFormat): MergeState {
  if (state.imageFormat === imageFormat || state.phase.kind === 'merging') return state;
  return { ...state, imageFormat, phase: IDLE };
}

export function setImageDpi(state: MergeState, imageDpi: ImageDpi): MergeState {
  if (state.imageDpi === imageDpi || state.phase.kind === 'merging') return state;
  return { ...state, imageDpi, phase: IDLE };
}

/** Switch between cards and the table. Allowed while merging: it changes only the layout. */
export function setView(state: MergeState, view: ListView): MergeState {
  return state.view === view ? state : { ...state, view };
}

/** Move an item to an absolute position (drag and drop). Out-of-range targets are clamped. */
export function moveItemTo(state: MergeState, id: string, index: number): MergeState {
  const from = state.items.findIndex((item) => item.id === id);
  if (from === -1) return state;
  const to = Math.max(0, Math.min(state.items.length - 1, Math.trunc(index)));
  return moveItem(state, id, to - from);
}

export function clearItems(state: MergeState): MergeState {
  return state.items.length === 0 ? state : edited(state, []);
}

export function setPhase(state: MergeState, phase: Phase): MergeState {
  return { ...state, phase };
}

/** The report on a saved file, ignored unless that file is still the one shown as done. */
export function setReport(state: MergeState, filename: string, report: PdfReport): MergeState {
  const { phase } = state;
  if (phase.kind !== 'done' || phase.filename !== filename) return state;
  return setPhase(state, { ...phase, report });
}

/** Progress that arrives after the merge ended (canceled, failed) is ignored. */
export function setProgress(
  state: MergeState,
  progress: MergeProgress | OcrProgress | OcrSetup,
): MergeState {
  return state.phase.kind === 'merging' ? setPhase(state, { kind: 'merging', progress }) : state;
}

// --- Limits ----------------------------------------------------------------

/** Above this, a single file isn't even read: browsers can't reliably hold it in one buffer. */
export const MAX_FILE_BYTES = 1024 ** 3;
/** Above this total, merging may exhaust the tab's memory, so we warn. */
export const WARN_TOTAL_BYTES = 300 * 1000 ** 2;

export const isTooBig = (file: File): boolean => file.size > MAX_FILE_BYTES;

// --- Selectors -------------------------------------------------------------

export type ReadyItem = Extract<MergeItem, { status: 'ready' }>;

export const readyItems = (state: MergeState): ReadyItem[] =>
  state.items.filter((item): item is ReadyItem => item.status === 'ready');

/** Names of the files that carry a digital signature. */
export const signedNames = (items: readonly ReadyItem[]): string[] =>
  items.filter((item) => item.info.features.signed).map((item) => item.file.name);

export const isChecking = (state: MergeState): boolean =>
  state.items.some((item) => item.status === 'checking');

export const firstLocked = (state: MergeState): MergeItem | undefined =>
  state.items.find((item) => item.status === 'locked');

export const hasErrors = (state: MergeState): boolean =>
  state.items.some((item) => item.status === 'error');

export const itemPages = (item: ReadyItem): ResolvedPages =>
  resolvePages(item.pages, item.info.pageCount);

/** The file's own pages an item uses, in output order: no blank pages; none when not valid. */
/** The file's chosen pages (1-based), without the blank pages that "blank" adds. */
export function filePages(item: ReadyItem): number[] {
  const pages = itemPages(item);
  return pages.ok ? pages.pages.filter((page) => page !== BLANK) : [];
}

/** Pages that will end up in the result. Files with a page selection that isn't valid count 0. */
export const totalPages = (state: MergeState): number =>
  readyItems(state).reduce((sum, item) => {
    const pages = itemPages(item);
    return sum + (pages.ok ? pages.pages.length : 0);
  }, 0);

export interface SizeEstimate {
  /** Bytes the chosen pages take up in their files, summed. */
  readonly total: number;
  /** The part of that which is images. */
  readonly images: number;
}

/**
 * A rough size for the result: each file contributes its size times the share of its pages
 * that are chosen. Shared fonts and images make the real file smaller, page images larger.
 */
export const estimateSize = (state: MergeState): SizeEstimate =>
  readyItems(state).reduce(
    (sum, item) => {
      const { pageCount, size } = item.info;
      if (!itemPages(item).ok || pageCount === 0) return sum;
      const share = filePages(item).length / pageCount;
      return {
        total: sum.total + size.total * share,
        images: sum.images + size.images * share,
      };
    },
    { total: 0, images: 0 },
  );

/** The first file whose page selection can't be used yet, if any. */
export const firstInvalidPages = (state: MergeState): ReadyItem | undefined =>
  readyItems(state).find((item) => !itemPages(item).ok);

/** The PDFs a file is cut into; only meaningful once its page selection is valid. */
export const itemParts = (item: ReadyItem): ResolvedParts => {
  const pages = itemPages(item);
  return resolveParts(item.split ?? EVERY_PAGE, pages.ok ? pages.pages : [], item.info.pageCount);
};

/** In split mode, the first file whose split settings can't be used yet, if any. */
export const firstInvalidParts = (state: MergeState): ReadyItem | undefined =>
  state.output === 'split'
    ? readyItems(state).find((item) => itemPages(item).ok && !itemParts(item).ok)
    : undefined;

/** How many PDFs a split will save. */
export const totalParts = (state: MergeState): number =>
  readyItems(state).reduce((sum, item) => {
    const parts = itemPages(item).ok ? itemParts(item) : undefined;
    return sum + (parts?.ok ? parts.parts.length : 0);
  }, 0);

/** The pages (1-based, each once, in order) whose text to read for an item's result. */
export function ocrPages(item: ReadyItem, output: OutputMode): number[] {
  const parts = output === 'split' ? itemParts(item) : undefined;
  const used = parts ? (parts.ok ? parts.parts.flat() : []) : filePages(item);
  return [...new Set(used)].filter((page) => page !== BLANK).sort((a, b) => a - b);
}

/** One page saved as an image: a file and its 1-based page number. */
export interface PageImage {
  readonly item: ReadyItem;
  readonly page: number;
}

/** Every page of the files to save as an image, in order (blank pages added by `blank` are skipped). */
export const pageImages = (state: MergeState): PageImage[] =>
  readyItems(state).flatMap((item) => filePages(item).map((page) => ({ item, page })));

/** `report.pdf`, page 3, JPEG → `report-p3.jpg`. */
export const pageImageName = ({ item, page }: PageImage, format: ImageFormat): string =>
  `${stripExtension(item.file.name) || 'file'}-p${page}.${imageExtension(format)}`;

/** The first file whose signature or stamp has no page to go on, if any. */
export const firstInvalidStamp = (state: MergeState): ReadyItem | undefined =>
  !savesPdf(state)
    ? undefined
    : readyItems(state).find((item) => itemPages(item).ok && itemStamp(item)?.ok === false);

/** A file to compare with the first, and the pages of each, as compared. */
export interface ComparePair {
  readonly item: ReadyItem;
  readonly key: string;
  readonly firstPages: readonly number[];
  readonly pages: readonly number[];
}

/** The first file and the files to compare with it; none until there are two to compare. */
export function comparePlan(state: MergeState): { first: ReadyItem; pairs: ComparePair[] } | null {
  const [first, ...others] = readyItems(state).filter((item) => itemPages(item).ok);
  if (!first || others.length === 0) return null;
  const firstPages = filePages(first);
  const pairs = others.map((item) => {
    const pages = filePages(item);
    return { item, key: comparisonKey(first, firstPages, item, pages), firstPages, pages };
  });
  return { first, pairs };
}

export function setComparison(state: MergeState, id: string, comparison: Comparison): MergeState {
  return { ...state, comparisons: { ...state.comparisons, [id]: comparison } };
}

/** Each file's comparison with the first, while it still matches the pages chosen; null if not run. */
export function currentComparisons(state: MergeState): Map<string, Comparison | null> {
  return new Map(
    (comparePlan(state)?.pairs ?? []).map(({ item, key }) => {
      const comparison = state.comparisons[item.id];
      return [item.id, comparison?.key === key ? comparison : null];
    }),
  );
}

/** Every file is compared and at least one differs from the first: there's a report to save. */
function canSaveComparison(state: MergeState): boolean {
  const comparisons = [...currentComparisons(state).values()];
  return (
    comparisons.length > 0 &&
    comparisons.every((comparison) => comparison?.status === 'done') &&
    comparisons.some((comparison) => comparison?.status === 'done' && comparison.differences.length)
  );
}

/** One file is enough: then the tool saves the chosen pages as a new PDF. */
export const canMerge = (state: MergeState): boolean =>
  state.phase.kind !== 'merging' &&
  !isChecking(state) &&
  readyItems(state).length > 0 &&
  (state.output !== 'compare' || canSaveComparison(state)) &&
  firstInvalidPages(state) === undefined &&
  firstInvalidParts(state) === undefined &&
  firstInvalidStamp(state) === undefined &&
  marginsProblem(state) === undefined;

/** Output name (without extension) used when the user leaves the field empty. */
export function defaultName(state: MergeState): string {
  const ready = readyItems(state);
  const only = ready.length === 1 ? ready[0] : undefined;
  const base = only && (stripExtension(only.file.name) || only.file.name);
  if (state.output === 'split') return base ? `${base}-split` : 'split';
  if (state.output === 'compare') return 'comparison';
  if (state.output === 'text') return base ?? 'text';
  if (state.output === 'images') {
    const images = pageImages(state);
    const [first] = images;
    if (images.length === 1 && first) return stripExtension(pageImageName(first, 'png'));
    return base ? `${base}-images` : 'images';
  }
  return base ? `${base}-edited` : 'merged';
}

/** Extension of the saved file: one image is saved as is, more go into a ZIP. */
export function outputExtension(state: MergeState): string {
  if (state.output === 'split') return 'zip';
  if (state.output === 'merge' || state.output === 'compare') return 'pdf';
  if (state.output === 'text') return 'txt';
  return pageImages(state).length === 1 ? imageExtension(state.imageFormat) : 'zip';
}

/** Files that will be read together (everything but errors) add up to a risky amount. */
export const isHeavy = (state: MergeState): boolean =>
  state.items
    .filter((item) => item.status !== 'error')
    .reduce((sum, item) => sum + item.file.size, 0) > WARN_TOTAL_BYTES;
