/** How each file is cut into separate PDFs. Pure: no DOM, unit-tested. */
import type { SanitizeReport } from '@lib/pdf';
import { BLANK, formatPageRanges, parsePageRanges, pluralize, stripExtension } from '@shared';
import { rangeErrorText } from './pages';

export type SplitMode = 'each' | 'every' | 'ranges';

export interface SplitSelection {
  readonly mode: SplitMode;
  /** Pages per PDF for "every", as typed. */
  readonly every: string;
  /** Page ranges for "ranges", one PDF per semicolon-separated group, as typed. */
  readonly ranges: string;
}

export const EVERY_PAGE: SplitSelection = { mode: 'each', every: '2', ranges: '' };

export const isSplitMode = (value: string): value is SplitMode =>
  value === 'each' || value === 'every' || value === 'ranges';

export type ResolvedParts =
  | { readonly ok: true; readonly parts: readonly (readonly number[])[]; readonly hint: string }
  | { readonly ok: false; readonly tone: 'hint' | 'error'; readonly message: string };

const RANGES_EXAMPLE = 'like 1–3; 4–6; 7';
/** Parts listed in the hint before it trails off. */
const HINT_PARTS = 6;

function partsHint(parts: readonly (readonly number[])[]): string {
  const shown = parts.slice(0, HINT_PARTS).map(formatPageRanges).join(' · ');
  return `${pluralize(parts.length, 'PDF')}: ${shown}${parts.length > HINT_PARTS ? ' · …' : ''}`;
}

const ok = (parts: number[][]): ResolvedParts => ({ ok: true, parts, hint: partsHint(parts) });

function chunks(pages: readonly number[], size: number): number[][] {
  const parts: number[][] = [];
  for (let start = 0; start < pages.length; start += size) {
    parts.push(pages.slice(start, start + size));
  }
  return parts;
}

/**
 * Cut the pages a file keeps (1-based, in output order, {@link BLANK} for a blank page) into the
 * PDFs to save. Ranges name pages of the file; pages the selection leaves out, and blank pages,
 * are dropped from them.
 */
export function resolveParts(
  split: SplitSelection,
  kept: readonly number[],
  pageCount: number,
): ResolvedParts {
  switch (split.mode) {
    case 'each':
      // A blank page alone would be an empty PDF.
      return ok(kept.filter((page) => page !== BLANK).map((page) => [page]));
    case 'every': {
      const size = Number(split.every.trim());
      if (!Number.isInteger(size) || size < 1 || split.every.trim() === '') {
        return {
          ok: false,
          tone: split.every.trim() === '' ? 'hint' : 'error',
          message: 'Type how many pages go in each PDF.',
        };
      }
      return ok(chunks(kept, size));
    }
    case 'ranges': {
      const groups = split.ranges
        .split(/[;\n]/)
        .map((group) => group.trim())
        .filter(Boolean);
      if (groups.length === 0) {
        return {
          ok: false,
          tone: 'hint',
          message: `Type the pages for each PDF, with semicolons between them, ${RANGES_EXAMPLE}.`,
        };
      }
      const keep = new Set(kept);
      const parts: number[][] = [];
      for (const group of groups) {
        const parsed = parsePageRanges(group, pageCount, { keepOrder: true });
        if (!parsed.ok) {
          return { ok: false, tone: 'error', message: rangeErrorText(parsed.error, pageCount) };
        }
        const part = parsed.pages.filter((page) => keep.has(page));
        if (part.length === 0) {
          return {
            ok: false,
            tone: 'error',
            message: `“${group}” has none of the pages you’re keeping.`,
          };
        }
        parts.push(part);
      }
      return ok(parts);
    }
  }
}

/** Longest page label kept in a file name before falling back to the part number. */
const MAX_LABEL = 40;

/** `report.pdf` + pages 1–3 → `report-p1-3.pdf`; long lists become `report-part4.pdf`. Any
 * extension is dropped, so `photo.jpg` gives `photo-p1.pdf`. */
export function partFilename(fileName: string, pages: readonly number[], index: number): string {
  const base = stripExtension(fileName) || 'file';
  const label = formatPageRanges(pages).replaceAll('–', '-').replaceAll(', ', '_');
  return label.length <= MAX_LABEL ? `${base}-p${label}.pdf` : `${base}-part${index + 1}.pdf`;
}

/** Make names unique inside one archive: a second `a.pdf` becomes `a (2).pdf`. */
export function uniqueNames(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    let candidate = name;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++) {
      candidate = name.replace(/(\.\w+)?$/, ` (${copy})$1`);
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

const NOTHING_REMOVED: SanitizeReport = {
  scripts: 0,
  launches: 0,
  submits: 0,
  attachments: 0,
  other: 0,
};

/** Add up what was left out of each file. */
export function sumReports(reports: readonly SanitizeReport[]): SanitizeReport {
  return reports.reduce(
    (total, report) => ({
      scripts: total.scripts + report.scripts,
      launches: total.launches + report.launches,
      submits: total.submits + report.submits,
      attachments: total.attachments + report.attachments,
      other: total.other + report.other,
    }),
    NOTHING_REMOVED,
  );
}
