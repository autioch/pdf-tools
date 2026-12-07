/** Pure state and transitions for the merge tool. No DOM, no I/O — fully unit-testable. */
import type { PdfInfo } from '@lib/pdf';

export type ItemStatus =
  | { readonly status: 'checking' }
  | { readonly status: 'ready'; readonly info: PdfInfo }
  | { readonly status: 'error'; readonly error: string };

export type MergeItem = { readonly id: string; readonly file: File } & ItemStatus;

export type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'merging' }
  | { readonly kind: 'done'; readonly filename: string }
  | { readonly kind: 'failed'; readonly message: string };

export interface MergeState {
  readonly items: readonly MergeItem[];
  readonly phase: Phase;
}

const IDLE: Phase = { kind: 'idle' };

export const initialState: MergeState = { items: [], phase: IDLE };

/** Any edit to the list invalidates a previous result or error message. */
const edited = (state: MergeState, items: readonly MergeItem[]): MergeState => ({
  items,
  phase: state.phase.kind === 'merging' ? state.phase : IDLE,
});

export function addItems(state: MergeState, items: readonly MergeItem[]): MergeState {
  return items.length === 0 ? state : edited(state, [...state.items, ...items]);
}

export function setItemStatus(state: MergeState, id: string, next: ItemStatus): MergeState {
  const index = state.items.findIndex((item) => item.id === id);
  const current = state.items[index];
  if (!current) return state;
  const items = state.items.slice();
  items[index] = { id: current.id, file: current.file, ...next };
  return { ...state, items };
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

export function clearItems(state: MergeState): MergeState {
  return state.items.length === 0 ? state : edited(state, []);
}

export function setPhase(state: MergeState, phase: Phase): MergeState {
  return { ...state, phase };
}

// --- Selectors -------------------------------------------------------------

export type ReadyItem = Extract<MergeItem, { status: 'ready' }>;

export const readyItems = (state: MergeState): ReadyItem[] =>
  state.items.filter((item): item is ReadyItem => item.status === 'ready');

export const isChecking = (state: MergeState): boolean =>
  state.items.some((item) => item.status === 'checking');

export const hasErrors = (state: MergeState): boolean =>
  state.items.some((item) => item.status === 'error');

export const totalPages = (state: MergeState): number =>
  readyItems(state).reduce((sum, item) => sum + item.info.pageCount, 0);

export const MIN_FILES_TO_MERGE = 2;

export const canMerge = (state: MergeState): boolean =>
  state.phase.kind !== 'merging' &&
  !isChecking(state) &&
  readyItems(state).length >= MIN_FILES_TO_MERGE;
