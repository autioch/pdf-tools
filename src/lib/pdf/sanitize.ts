import { PDFArray, PDFDict, PDFName, type PDFDocument, type PDFObject } from '@cantoo/pdf-lib';
import { name } from './objects';

/** How many risky things were removed from a document, by kind. */
export interface SanitizeReport {
  /** JavaScript actions. */
  readonly scripts: number;
  /** Actions that open other programs or files (`Launch`, `GoToR`, `GoToE`). */
  readonly launches: number;
  /** Actions that send form data or load it from elsewhere (`SubmitForm`, `ImportData`). */
  readonly submits: number;
  /** Attached files (file attachment annotations). */
  readonly attachments: number;
  /** Media and other active annotations or actions (sound, movie, 3D, renditions…). */
  readonly other: number;
}

type Kind = keyof SanitizeReport;

/** Actions that stay: links to web pages, jumps within the document, viewer commands. */
const SAFE_ACTIONS = new Set(['URI', 'GoTo', 'Named']);
const ACTION_KINDS: Record<string, Kind> = {
  JavaScript: 'scripts',
  Launch: 'launches',
  GoToR: 'launches',
  GoToE: 'launches',
  SubmitForm: 'submits',
  ImportData: 'submits',
};
const ANNOTATION_KINDS: Record<string, Kind> = {
  FileAttachment: 'attachments',
  Sound: 'other',
  Movie: 'other',
  Screen: 'other',
  RichMedia: 'other',
  '3D': 'other',
};

const nameValue = (value: PDFObject | undefined): string | undefined =>
  value instanceof PDFName ? value.decodeText() : undefined;

/** The kind of a single action dictionary, or undefined when it is safe to keep. */
export function riskyActionKind(action: PDFDict): Kind | undefined {
  const type = nameValue(action.get(name('S')));
  if (type === undefined) return action.has(name('JS')) ? 'scripts' : undefined;
  if (SAFE_ACTIONS.has(type)) return undefined;
  return ACTION_KINDS[type] ?? 'other';
}

const MEDIA_ACTIONS = new Set(['Rendition', 'Movie', 'Sound', 'RichMediaExecute', 'GoTo3DView']);

/**
 * Like {@link riskyActionKind}, for scanning arbitrary dictionaries: `/S` also appears outside
 * actions (structure elements, soft masks, page labels), so only known action types count.
 */
export function knownRiskyActionKind(dict: PDFDict): Kind | undefined {
  const type = nameValue(dict.get(name('S')));
  if (type === undefined) return dict.has(name('JS')) ? 'scripts' : undefined;
  if (MEDIA_ACTIONS.has(type)) return 'other';
  return ACTION_KINDS[type];
}

/** The kind of an annotation that must go entirely, or undefined. */
export function riskyAnnotationKind(annotation: PDFDict): Kind | undefined {
  const subtype = nameValue(annotation.get(name('Subtype')));
  return subtype === undefined ? undefined : ANNOTATION_KINDS[subtype];
}

/** Every action in a chain (`/Next` may hold one action or an array of them). */
function* actionChain(
  value: PDFObject | undefined,
  doc: PDFDocument,
  depth = 0,
): Generator<PDFDict> {
  if (depth > 32) return; // malformed or cyclic chains
  const resolved = value === undefined ? undefined : doc.context.lookup(value);
  if (resolved instanceof PDFArray) {
    for (const item of resolved.asArray()) yield* actionChain(item, doc, depth + 1);
  } else if (resolved instanceof PDFDict) {
    yield resolved;
    yield* actionChain(resolved.get(name('Next')), doc, depth + 1);
  }
}

class Tally {
  readonly counts: Record<Kind, number> = {
    scripts: 0,
    launches: 0,
    submits: 0,
    attachments: 0,
    other: 0,
  };

  add(kind: Kind): void {
    this.counts[kind] += 1;
  }

  /** Count the risky actions of a chain; true if any was found. */
  chain(value: PDFObject | undefined, doc: PDFDocument): boolean {
    let found = false;
    for (const action of actionChain(value, doc)) {
      const kind = riskyActionKind(action);
      if (kind) {
        this.add(kind);
        found = true;
      }
    }
    return found;
  }

  /** Drop an additional-actions dictionary (`/AA`), counting what it held. */
  additionalActions(owner: PDFDict, doc: PDFDocument): void {
    const aa = owner.lookupMaybe(name('AA'), PDFDict);
    if (!aa) return;
    for (const [, value] of aa.entries()) this.chain(value, doc);
    owner.delete(name('AA'));
  }
}

function sanitizeAnnotation(annotation: PDFDict, doc: PDFDocument, tally: Tally): boolean {
  const kind = riskyAnnotationKind(annotation);
  if (kind) {
    tally.add(kind);
    return false;
  }
  if (tally.chain(annotation.get(name('A')), doc)) annotation.delete(name('A'));
  tally.additionalActions(annotation, doc);
  // Form field actions (validate, calculate, format scripts) live on the field and its parents.
  let parent = annotation.lookupMaybe(name('Parent'), PDFDict);
  for (let depth = 0; parent && depth < 32; depth++) {
    tally.additionalActions(parent, doc);
    parent = parent.lookupMaybe(name('Parent'), PDFDict);
  }
  return true;
}

/**
 * Remove active content from every page of `doc`, in place: page and annotation actions other
 * than links and in-document jumps, form field scripts, and attachment or media annotations.
 * The document catalog is not touched: merged output builds a fresh one.
 */
export function sanitizePages(doc: PDFDocument): SanitizeReport {
  const tally = new Tally();
  for (const page of doc.getPages()) {
    tally.additionalActions(page.node, doc);
    const annots = page.node.lookupMaybe(name('Annots'), PDFArray);
    if (!annots) continue;
    const kept = annots.asArray().filter((ref) => {
      const annotation = doc.context.lookup(ref);
      return !(annotation instanceof PDFDict) || sanitizeAnnotation(annotation, doc, tally);
    });
    if (kept.length !== annots.size()) page.node.set(name('Annots'), doc.context.obj(kept));
  }
  return { ...tally.counts };
}

/** True if a report lists anything removed. */
export const removedAnything = (report: SanitizeReport): boolean =>
  Object.values(report).some((count) => count > 0);
