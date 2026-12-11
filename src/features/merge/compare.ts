/** Comparing each file with the first: what was found, and how to say it. Pure: no DOM. */
import { formatPageRanges, pluralize } from '@shared';

/** A pair of pages that differ: 1-based page numbers, null where one file has no page there. */
export interface PageDifference {
  readonly first: number | null;
  readonly other: number | null;
  readonly text: boolean;
  readonly looks: boolean;
}

/** A file's comparison with the first file, for the pages chosen in both when it started. */
export type Comparison =
  | {
      readonly key: string;
      readonly status: 'running';
      readonly done: number;
      readonly total: number;
    }
  | {
      readonly key: string;
      readonly status: 'done';
      readonly differences: readonly PageDifference[];
    }
  | { readonly key: string; readonly status: 'failed' };

/** Identifies what a comparison looked at, so a change to either file's pages starts a new one. */
export const comparisonKey = (
  first: { readonly id: string },
  firstPages: readonly number[],
  other: { readonly id: string },
  otherPages: readonly number[],
): string => `${first.id}:${firstPages.join()}|${other.id}:${otherPages.join()}`;

/** Pages paired by position: the first chosen page of each file, then the second, and so on. */
export function pairPages(
  first: readonly number[],
  other: readonly number[],
): { first: number | null; other: number | null }[] {
  return Array.from({ length: Math.max(first.length, other.length) }, (_, index) => ({
    first: first[index] ?? null,
    other: other[index] ?? null,
  }));
}

/** "It has 2 more pages." / "It has 1 page fewer." / null for the same count. */
function countNote(differences: readonly PageDifference[]): string | null {
  const extra = differences.filter((pair) => pair.first === null).length;
  const missing = differences.filter((pair) => pair.other === null).length;
  if (extra) return `${pluralize(extra, 'more page')}.`;
  if (missing) return `${pluralize(missing, 'page')} fewer.`;
  return null;
}

/** What a table cell says about one side (text or looks) of a finished comparison. */
export function describeComparison(
  differences: readonly PageDifference[],
  side: 'text' | 'looks',
): string {
  const pages = differences
    .filter((pair) => pair[side] && pair.first !== null && pair.other !== null)
    .map((pair) => pair.other ?? 0);
  const same = side === 'text' ? 'Same text' : 'Looks the same';
  const changed =
    side === 'text'
      ? `Text differs on ${pages.length === 1 ? 'page' : 'pages'} ${formatPageRanges(pages)}`
      : `Looks different on ${pages.length === 1 ? 'page' : 'pages'} ${formatPageRanges(pages)}`;
  const note = countNote(differences);
  const main = pages.length ? `${changed}.` : `${same}${note ? ' on the shared pages' : ''}.`;
  return note ? `${main} ${note}` : main;
}
