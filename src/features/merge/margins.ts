/** The "Margins" output option: what's typed, and the margins it gives. Pure: no DOM. */
import type { Margins } from '@lib/pdf';

export type MarginMode = 'add' | 'trim';

/** Sides in the order the fields show them. */
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Side = (typeof SIDES)[number];

export interface MarginSettings {
  /** Off when null. */
  readonly mode: MarginMode | null;
  /** One width for every side, in mm, as typed. */
  readonly all: string;
  /** "Set each side" is ticked: `sides` apply instead of `all`. */
  readonly each: boolean;
  readonly sides: Readonly<Record<Side, string>>;
}

export const NO_MARGINS: MarginSettings = {
  mode: null,
  all: '10',
  each: false,
  sides: { top: '10', right: '10', bottom: '10', left: '10' },
};

export const isMarginMode = (value: string): value is MarginMode =>
  value === 'add' || value === 'trim';

/** Widest margin accepted, in mm: more would leave little of an A4 page. */
const MAX_MM = 100;
const POINTS_PER_MM = 72 / 25.4;

/** Millimeters as typed ("12", "7,5"), or null when it isn't a width we take. */
function millimeters(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= MAX_MM ? value : null;
}

export type ResolvedMargins =
  | { readonly ok: true; readonly margins: Margins | undefined }
  | { readonly ok: false; readonly message: string };

/** The margins to apply, in points, or why the typed widths can't be used. */
export function resolveMargins(settings: MarginSettings): ResolvedMargins {
  const { mode } = settings;
  if (mode === null) return { ok: true, margins: undefined };
  const widths = SIDES.map((side) =>
    millimeters(settings.each ? settings.sides[side] : settings.all),
  );
  const [top, right, bottom, left] = widths;
  if (top == null || right == null || bottom == null || left == null) {
    return { ok: false, message: `Type a margin from 0 to ${MAX_MM} mm, like 10 or 7.5.` };
  }
  const points = (mm: number) => mm * POINTS_PER_MM;
  return {
    ok: true,
    margins: {
      mode,
      top: points(top),
      right: points(right),
      bottom: points(bottom),
      left: points(left),
    },
  };
}

/** What the chosen mode does to the pages, to show under the fields. */
export function marginHint(mode: MarginMode): string {
  return mode === 'add'
    ? 'Pages keep their size; what’s on them shrinks to make room.'
    : 'The edges are hidden, not removed: a PDF editor can show them again.';
}
