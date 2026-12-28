/** A file's signature or stamp: its settings and which pages get it. Pure. */
import type { StampSpot } from '@shared';

/** Which of the file's chosen pages get the image. */
export type StampPages = 'last' | 'first' | 'all' | 'number';

export interface StampSettings {
  /** The image as the visitor chose it; turned into a PNG when previewed and saved. */
  readonly image: File;
  /** Make near-white pixels see-through, for a photo of a signature on paper. */
  readonly removeWhite: boolean;
  readonly pages: StampPages;
  /** The page number typed for `pages: 'number'`, as typed. */
  readonly page: string;
  readonly spot: StampSpot;
  /** Width as a percentage of the page's width. */
  readonly size: number;
}

/** Settings the fields can change; the image itself comes from the file input. */
export type StampPatch = Partial<Omit<StampSettings, 'image'>>;

/** A signature is about a quarter of a page wide. */
const INITIAL_SIZE = 25;

export const newStamp = (image: File): StampSettings => ({
  image,
  removeWhite: false,
  pages: 'last',
  page: '',
  spot: 'bottom-right',
  size: INITIAL_SIZE,
});

export const isStampPages = (value: string): value is StampPages =>
  value === 'last' || value === 'first' || value === 'all' || value === 'number';

export const isStampSpot = (value: string): value is StampSpot =>
  value === 'bottom-right' ||
  value === 'bottom-left' ||
  value === 'bottom-center' ||
  value === 'top-right';

export type StampTarget =
  | { readonly ok: true; readonly pages: readonly number[] }
  | { readonly ok: false; readonly message: string };

/**
 * The pages (1-based, as in the file) that get the image, out of `chosen`, the pages kept in the
 * order they're saved. "Last" and "first" follow that order, so they mean the result's last and
 * first page from this file.
 */
export function stampTarget(stamp: StampSettings, chosen: readonly number[]): StampTarget {
  if (stamp.pages === 'all') return { ok: true, pages: [...new Set(chosen)] };
  if (stamp.pages === 'number') {
    const text = stamp.page.trim();
    const page = Number(text);
    if (text === '' || !Number.isInteger(page)) {
      return { ok: false, message: 'Type the number of the page to put it on.' };
    }
    if (!chosen.includes(page)) {
      return { ok: false, message: `Page ${text} isn’t among the pages you’re keeping.` };
    }
    return { ok: true, pages: [page] };
  }
  const page = stamp.pages === 'first' ? chosen[0] : chosen.at(-1);
  return page === undefined ? { ok: true, pages: [] } : { ok: true, pages: [page] };
}
