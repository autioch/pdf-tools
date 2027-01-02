/** Everything the file details show about one file: facts, size and notices. Pure; no DOM. */
import type { PdfFont, PdfInfo, PdfPageSize, PdfSizeBreakdown } from '@lib/pdf';
import { formatBytes, pluralize } from '@shared';
import { describeAccessibility, fileNotices, pageSizeLabel, type Notice } from './describe';

type FactKey =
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

export function describePageSizes(sizes: readonly PdfPageSize[]): string | null {
  if (sizes.length === 0) return null;
  if (sizes.length === 1 && sizes[0]) return pageSizeLabel(sizes[0]);
  return `Mixed: ${sizes.map((s) => `${s.count}× ${pageSizeLabel(s)}`).join(', ')}`;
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

/** What a person can click or fill in that the merge keeps, e.g. "12 form fields, 3 links". */
function describeInteractive({ formFields, links, bookmarks }: PdfInfo['features']): string {
  const parts = [
    formFields > 0 ? pluralize(formFields, 'form field') : null,
    links > 0 ? pluralize(links, 'link') : null,
    bookmarks ? 'bookmarks' : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'None';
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
    notices: fileNotices(info, unlocked),
  };
}

/** Default date format: the visitor's locale, e.g. "3 Mar 2024, 10:00". */
export function createDateFormatter(locale?: string): (date: Date) => string {
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (date) => format.format(date);
}
