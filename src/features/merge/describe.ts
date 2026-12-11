/** Turns raw PDF info into display-ready text for one file. Pure; no DOM. */
import type {
  PdfFont,
  PdfInfo,
  PdfPageSize,
  PdfPermissions,
  PdfSizeBreakdown,
  SanitizeReport,
} from '@lib/pdf';
import { formatBytes, formatPageRanges, pluralize } from '@shared';

export type FactKey =
  | 'pages'
  | 'pageSize'
  | 'fileSize'
  | 'fileSaved'
  | 'title'
  | 'author'
  | 'madeWith'
  | 'version'
  | 'created'
  | 'modified'
  | 'interactive'
  | 'accessibility';

type SizePartKey = 'images' | 'fonts' | 'content' | 'attachments' | 'metadata' | 'other';

interface SizePart {
  readonly key: SizePartKey;
  readonly label: string;
  readonly bytes: number;
  /** Share of the total, 0–1. */
  readonly share: number;
}

interface Notice {
  readonly tone: 'warning' | 'info';
  readonly text: string;
}

export interface FileDetails {
  readonly summary: string;
  readonly excerpt: string | null;
  /** Every key is always present so files line up when compared; null means unknown. */
  readonly facts: Readonly<Record<FactKey, string | null>>;
  readonly sizeParts: readonly SizePart[];
  /** Embedded fonts and their sizes, or null when the file carries none. */
  readonly fonts: string | null;
  readonly notices: readonly Notice[];
}

export interface FileInput {
  readonly size: number;
  readonly lastModified: number;
}

const SIZE_LABELS: Record<SizePartKey, string> = {
  images: 'Images',
  fonts: 'Fonts',
  content: 'Text & drawings',
  attachments: 'Attachments',
  metadata: 'Metadata',
  other: 'Structure & other',
};

/** A file this image-heavy with no readable text is almost certainly a scan (or a photo set). */
const SCAN_IMAGE_SHARE = 0.7;

function pageSizeLabel(size: PdfPageSize): string {
  const base = size.name ?? `${size.widthMm} × ${size.heightMm} mm`;
  return size.name && size.orientation === 'landscape' ? `${base} landscape` : base;
}

export function describePageSizes(sizes: readonly PdfPageSize[]): string | null {
  if (sizes.length === 0) return null;
  if (sizes.length === 1 && sizes[0]) return pageSizeLabel(sizes[0]);
  return `Mixed: ${sizes.map((s) => `${s.count}× ${pageSizeLabel(s)}`).join(', ')}`;
}

/** Sizes named in the page-size hint before the rest are counted. */
const MAX_HINT_SIZES = 3;

/**
 * The hint under "Page size" when it's "Keep as is": the sizes the result will have, unless
 * every page is one standard size. Null when there's nothing worth pointing out.
 */
export function pageSizeHint(files: readonly (readonly PdfPageSize[])[]): string | null {
  const sizes = files.flat();
  const labels = [...new Set(sizes.map(pageSizeLabel))];
  const [only] = sizes;
  if (labels.length === 0 || (labels.length === 1 && only?.name)) return null;
  const rest = labels.length - MAX_HINT_SIZES;
  const named = labels.slice(0, MAX_HINT_SIZES).join(', ') + (rest > 0 ? ` and ${rest} more` : '');
  return labels.length === 1
    ? `Pages keep their size, ${named}. Choose A4 or Letter to change it.`
    : `Pages keep their own sizes: ${named}. Choose A4 or Letter to make them match.`;
}

/** Fonts listed by name before the rest are counted. */
const MAX_FONTS = 5;

/** "Inter (subset) 120 KB, Arial 40 KB", or null when no font is embedded. */
export function describeFonts(fonts: readonly PdfFont[]): string | null {
  if (fonts.length === 0) return null;
  const shown = fonts
    .slice(0, MAX_FONTS)
    .map((font) => `${font.name}${font.subset ? ' (subset)' : ''} ${formatBytes(font.bytes)}`)
    .join(', ');
  const rest = fonts.length - MAX_FONTS;
  return rest > 0 ? `${shown} and ${rest} more` : shown;
}

function sizeParts(size: PdfSizeBreakdown): SizePart[] {
  const keys: SizePartKey[] = ['images', 'fonts', 'content', 'attachments', 'metadata', 'other'];
  return keys.map((key) => ({
    key,
    label: SIZE_LABELS[key],
    bytes: size[key],
    share: size.total > 0 ? size[key] / size.total : 0,
  }));
}

/** Image-heavy with no readable text: the pages are pictures of text, if any. */
export const looksScanned = ({ excerpt, imageCount, size }: PdfInfo): boolean =>
  excerpt === null &&
  imageCount > 0 &&
  size.total > 0 &&
  size.images / size.total >= SCAN_IMAGE_SHARE;

function notices(info: PdfInfo, unlocked: boolean): Notice[] {
  const list: Notice[] = [];
  if (unlocked) {
    list.push({ tone: 'info', text: 'Opened with your password. The merged file won’t have one.' });
  }
  if (info.restrictions) {
    list.push({
      tone: 'info',
      text: `Opens without a password, but its owner doesn’t allow ${describeLimits(info.restrictions)}. The merged file keeps these limits unless you remove them below.`,
    });
  } else if (info.limitsOnly) {
    list.push({
      tone: 'info',
      text: 'Has an owner password that doesn’t limit anything, so it opened without one. The merged file won’t have it.',
    });
  }
  const { features } = info;
  if (features.javascript) {
    list.push({
      tone: 'warning',
      text: 'Has scripts. They’ll be removed from the merged file.',
    });
  }
  if (features.riskyActions) {
    list.push({
      tone: 'warning',
      text: 'Has links or buttons that open programs or send data. They’ll be removed from the merged file.',
    });
  }
  if (features.attachments) {
    list.push({
      tone: 'info',
      text: 'Has attached files. They won’t be in the merged file.',
    });
  }
  if (features.tagged) {
    list.push({
      tone: 'info',
      text: 'Has tags that tell screen readers the reading order and headings. They’re kept when you save this file on its own with all its pages in order; merging or picking pages drops them.',
    });
  }
  if (looksScanned(info)) {
    list.push({
      tone: 'info',
      text: 'Looks like a scan: the pages are images, with no text to select.',
    });
  }
  return list;
}

/** What a person can click or fill in that the merge keeps, e.g. "12 form fields, 3 links". */
function describeInteractive({ formFields, links, bookmarks }: PdfInfo['features']): string {
  const parts = [
    formFields > 0 ? pluralize(formFields, 'form field') : null,
    links > 0 ? pluralize(links, 'link') : null,
    bookmarks ? 'bookmarks' : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'None';
}

/** "en-US" → "American English"; a tag the browser doesn't know is shown as written. */
function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** Whether screen readers get tags (reading order, headings) and the language to read in. */
export function describeAccessibility({
  tagged,
  language,
}: Pick<PdfInfo['features'], 'tagged' | 'language'>): string {
  const tags = tagged ? 'Tagged' : 'Not tagged';
  return language ? `${tags}, ${languageName(language)}` : tags;
}

export function describeFile(
  info: PdfInfo,
  file: FileInput,
  formatDate: (date: Date) => string,
  unlocked = false,
): FileDetails {
  const date = (iso: string | null) => (iso ? formatDate(new Date(iso)) : null);
  const pageSize = describePageSizes(info.pageSizes);
  const fileSize = formatBytes(file.size);
  const { metadata } = info;

  return {
    summary: [pluralize(info.pageCount, 'page'), pageSize, fileSize].filter(Boolean).join(' · '),
    excerpt: info.excerpt,
    facts: {
      pages: String(info.pageCount),
      pageSize,
      fileSize,
      fileSaved: file.lastModified > 0 ? formatDate(new Date(file.lastModified)) : null,
      title: metadata.title,
      author: metadata.author,
      madeWith: metadata.creator ?? metadata.producer,
      version: info.version ? `PDF ${info.version}` : null,
      created: date(metadata.created),
      modified: date(metadata.modified),
      interactive: describeInteractive(info.features),
      accessibility: describeAccessibility(info.features),
    },
    sizeParts: sizeParts(info.size),
    fonts: describeFonts(info.fonts),
    notices: notices(info, unlocked),
  };
}

/** Default date format: the visitor's locale, e.g. "3 Mar 2024, 10:00". */
export function createDateFormatter(locale?: string): (date: Date) => string {
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (date) => format.format(date);
}

/** "a, b or c". */
const joinOr = (items: readonly string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} or ${items.at(-1) ?? ''}`;

/**
 * A warning about signed sources, or null. Copying pages changes the bytes a signature covers,
 * so no tool can keep it valid.
 */
export function describeSigned(names: readonly string[]): string | null {
  const quoted = names.map((name) => `“${name}”`);
  if (quoted.length === 0) return null;
  const who =
    quoted.length === 1
      ? `${quoted[0] ?? ''} was`
      : `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1) ?? ''} were`;
  return `${who} digitally signed. Signatures don’t carry over, so what you saved isn’t signed.`;
}

/** "Pages 3 and 7 look blank.", or null when none do. */
export function describeBlank(pages: readonly number[]): string | null {
  if (pages.length === 0) return null;
  if (pages.length === 1) return `Page ${pages[0] ?? ''} looks blank.`;
  const ranges = formatPageRanges(pages);
  const last = ranges.lastIndexOf(', ');
  const listed = last < 0 ? ranges : `${ranges.slice(0, last)} and ${ranges.slice(last + 2)}`;
  return `Pages ${listed} look blank.`;
}

/** What a file's owner forbids, as a phrase: "copying text, editing or adding comments". */
export function describeLimits(limits: PdfPermissions): string {
  const forbidden = [
    limits.printing === 'none' ? 'printing' : null,
    limits.printing === 'low' ? 'high-quality printing' : null,
    limits.copying ? null : 'copying text',
    limits.modifying ? null : 'editing',
    limits.annotating ? null : 'adding comments',
    limits.fillingForms ? null : 'filling in forms',
    limits.documentAssembly ? null : 'rearranging pages',
  ].filter((item): item is string => item !== null);
  // Only the accessibility bit is off: rare, and too technical to name.
  return forbidden.length > 0 ? joinOr(forbidden) : 'some uses of its text';
}

/** The note under the password field: what's missing, or what the password means. */
export function passwordHint(password: string, splitting: boolean): string {
  if (password === '') {
    return splitting
      ? 'Type a password, or the files will be saved without one.'
      : 'Type a password, or the file will be saved without one.';
  }
  const who = splitting
    ? 'Every PDF in the ZIP gets this password.'
    : 'Anyone opening the file will need it.';
  return `${who} Keep it somewhere safe: a lost password can’t be recovered.`;
}

/** What the merge left out, as a sentence for the done message; null when nothing was. */
export function describeRemoved(report: SanitizeReport): string | null {
  const parts = [
    report.scripts > 0 ? pluralize(report.scripts, 'script') : null,
    report.attachments > 0 ? pluralize(report.attachments, 'attached file') : null,
    report.launches + report.submits + report.other > 0
      ? pluralize(
          report.launches + report.submits + report.other,
          'risky link or button',
          'risky links or buttons',
        )
      : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return null;
  const last = parts.pop();
  const list = parts.length > 0 ? `${parts.join(', ')} and ${last}` : last;
  return `Left out for safety: ${list}.`;
}
