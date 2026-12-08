import type { PDFDict } from '@cantoo/pdf-lib';
import { PDFArray, PDFRef, PDFStream, type PDFContext, type PDFObject } from '@cantoo/pdf-lib';
import { dictOf } from './objects';

/** Passes before giving up: each one can reveal new duplicates (identical fonts that pointed at
 *  two copies of the same font file match once those copies are merged). */
const MAX_PASSES = 5;

function fnv1a(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash.toString(36);
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, index) => byte === b[index]);

/** The dictionary in a stable form: keys sorted, so the same entries in another order match. */
function dictKey(dict: PDFDict): string {
  return dict
    .entries()
    .map(([key, value]) => `${key.toString()} ${value.toString()}`)
    .sort()
    .join('\n');
}

/** Point every ref in `object` that `replace` knows at its replacement. */
function remap(object: PDFObject, replace: ReadonlyMap<string, PDFRef>): void {
  const stack: PDFObject[] = [object];
  for (let item = stack.pop(); item; item = stack.pop()) {
    const swap = (value: PDFObject) =>
      value instanceof PDFRef ? replace.get(value.toString()) : undefined;
    if (item instanceof PDFArray) {
      item.asArray().forEach((value, index) => {
        const next = swap(value);
        if (next && item instanceof PDFArray) item.set(index, next);
        else stack.push(value);
      });
      continue;
    }
    const dict = dictOf(item);
    if (!dict) continue;
    for (const [key, value] of dict.entries()) {
      const next = swap(value);
      if (next) dict.set(key, next);
      else stack.push(value);
    }
  }
}

/**
 * Make streams with the same dictionary and bytes (fonts, logos, images repeated across merged
 * files) share one copy. Duplicates are left unreferenced, for pruning to remove.
 * Returns how many streams now point elsewhere.
 */
export function dedupeStreams(context: PDFContext): number {
  let total = 0;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const seen = new Map<string, { ref: PDFRef; bytes: Uint8Array }[]>();
    const replace = new Map<string, PDFRef>();
    for (const [ref, object] of context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFStream)) continue;
      const bytes = object.getContents();
      const key = `${dictKey(object.dict)}\n${bytes.length}:${fnv1a(bytes)}`;
      const candidates = seen.get(key) ?? [];
      const original = candidates.find((candidate) => sameBytes(candidate.bytes, bytes));
      if (original) replace.set(ref.toString(), original.ref);
      else seen.set(key, [...candidates, { ref, bytes }]);
    }
    if (replace.size === 0) break;
    total += replace.size;
    for (const [, object] of context.enumerateIndirectObjects()) remap(object, replace);
    for (const value of Object.values(context.trailerInfo)) {
      if (value) remap(value as PDFObject, replace);
    }
  }
  return total;
}
