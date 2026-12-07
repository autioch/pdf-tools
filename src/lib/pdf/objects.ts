import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';

export const name = (value: string): PDFName => PDFName.of(value);

/** The dictionary of a dict or stream object, or undefined. */
export function dictOf(object: PDFObject | undefined): PDFDict | undefined {
  if (object instanceof PDFStream) return object.dict;
  if (object instanceof PDFDict) return object;
  return undefined;
}

/** Collect the refs held directly in a value (a ref, or an array of refs). */
export function refsIn(value: PDFObject | undefined): PDFRef[] {
  if (value instanceof PDFRef) return [value];
  if (value instanceof PDFArray) {
    return value.asArray().filter((item): item is PDFRef => item instanceof PDFRef);
  }
  return [];
}

/** Every indirect object in the document, with its ref key. */
export function* indirectObjects(context: PDFContext): Generator<[key: string, object: PDFObject]> {
  for (const [ref, object] of context.enumerateIndirectObjects()) yield [ref.toString(), object];
}

/**
 * Visit every dictionary reachable inside `object` without following refs
 * (each indirect object is visited on its own by {@link indirectObjects}).
 */
export function walkDicts(object: PDFObject, visit: (dict: PDFDict) => void): void {
  const dict = dictOf(object);
  if (dict) {
    visit(dict);
    for (const [, value] of dict.entries()) walkDicts(value, visit);
  } else if (object instanceof PDFArray) {
    for (const item of object.asArray()) walkDicts(item, visit);
  }
}
