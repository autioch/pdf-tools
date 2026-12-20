/** What a save hands the PDF worker, worked out from the state. Pure: no DOM, unit-tested. */
import { toFilename } from '@lib/files';
import type { MergeOptions, Rotation } from '@lib/pdf';
import {
  defaultName,
  outputExtension,
  outputMargins,
  outputPassword,
  outputWatermark,
  SHRINK,
  type MergeItem,
  type MergeState,
} from './state';

/** The finishing options every saved PDF gets, merged or split. */
export type FinishSettings = Required<
  Pick<
    MergeOptions,
    | 'pageSize'
    | 'pageNumbers'
    | 'watermark'
    | 'margins'
    | 'flatten'
    | 'compress'
    | 'password'
    | 'removeRestrictions'
  >
>;

/** The result's finishing options; settings that are off are undefined. */
export function finishSettings(state: MergeState): FinishSettings {
  return {
    pageSize: state.pageSize ?? undefined,
    pageNumbers: state.pageNumbers ?? undefined,
    watermark: outputWatermark(state),
    margins: outputMargins(state),
    flatten: state.flatten,
    compress: state.shrink ? { ...SHRINK[state.shrink], keepSharp: state.keepSharp } : undefined,
    password: outputPassword(state),
    removeRestrictions: state.removeRestrictions,
  };
}

/** The base name used when nothing usable is typed, by kind of result. */
const FALLBACK: Readonly<Record<MergeState['output'], string>> = {
  merge: 'merged',
  split: 'split',
  images: 'images',
  compare: 'comparison',
  text: 'text',
};

/** The name to save under: what was typed, or the default, made safe, with its extension. */
export function outputFilename(state: MergeState, typed: string): string {
  const extension = outputExtension(state);
  // One page saved as images is a single image file, not a ZIP of them.
  const fallback =
    state.output === 'images' && extension !== 'zip' ? 'page' : FALLBACK[state.output];
  return toFilename(typed.trim() || defaultName(state), extension, fallback);
}

/** The worker counts pages from 0; the state from 1. */
export const zeroBasedRotations = (item: MergeItem): Record<number, Rotation> =>
  Object.fromEntries(
    Object.entries(item.rotations ?? {}).map(([page, turn]) => [Number(page) - 1, turn]),
  );
