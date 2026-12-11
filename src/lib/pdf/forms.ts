import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFObjectCopier,
  PDFRef,
  PDFString,
  type PDFDocument,
  type PDFPage,
} from '@cantoo/pdf-lib';

/** The form fields one source brought into the output. */
export interface CopiedForm {
  /** Top-level fields, already trimmed to widgets on the copied pages. */
  readonly roots: readonly PDFRef[];
  /** The source form's default resources (fonts for field text), copied into the output. */
  readonly resources?: PDFDict | undefined;
  /** The source form's default appearance string. */
  readonly appearance?: PDFString | PDFHexString | undefined;
}

const MAX_DEPTH = 32;

const fieldName = (field: PDFDict): string | undefined => {
  const value = field.lookup(PDFName.of('T'));
  return value instanceof PDFString || value instanceof PDFHexString
    ? value.decodeText()
    : undefined;
};

/** Keep only the parts of a field tree that end in a widget on a copied page. */
function trim(
  output: PDFDocument,
  ref: PDFRef,
  widgets: ReadonlySet<string>,
  depth: number,
): boolean {
  const field = output.context.lookup(ref);
  if (!(field instanceof PDFDict) || depth > MAX_DEPTH) return false;
  const kids = field.lookup(PDFName.of('Kids'));
  if (!(kids instanceof PDFArray)) return widgets.has(ref.toString());
  const kept = kids
    .asArray()
    .filter((kid): kid is PDFRef => kid instanceof PDFRef && trim(output, kid, widgets, depth + 1));
  field.set(PDFName.of('Kids'), output.context.obj(kept));
  return kept.length > 0 || widgets.has(ref.toString());
}

/**
 * Find the form fields whose widgets landed on `pages` (pages of `output` copied from `source`).
 * Copying a page brings a widget's whole field along, including widgets on pages that weren't
 * chosen; those are cut from the field tree here and pruned later.
 */
export function collectForm(
  source: PDFDocument,
  output: PDFDocument,
  pages: readonly PDFPage[],
): CopiedForm {
  const widgets = new Set<string>();
  const roots = new Map<string, PDFRef>();
  for (const page of pages) {
    const annots = page.node.lookup(PDFName.of('Annots'));
    if (!(annots instanceof PDFArray)) continue;
    for (const item of annots.asArray()) {
      if (!(item instanceof PDFRef)) continue;
      const annot = output.context.lookup(item);
      if (!(annot instanceof PDFDict) || annot.get(PDFName.of('Subtype')) !== PDFName.of('Widget'))
        continue;
      widgets.add(item.toString());
      let root = item;
      let field: PDFDict = annot;
      for (let depth = 0; depth < MAX_DEPTH; depth++) {
        const parent = field.get(PDFName.of('Parent'));
        const next = parent instanceof PDFRef ? output.context.lookup(parent) : undefined;
        if (!(parent instanceof PDFRef) || !(next instanceof PDFDict)) break;
        root = parent;
        field = next;
      }
      roots.set(root.toString(), root);
    }
  }
  const kept = [...roots.values()].filter((root) => trim(output, root, widgets, 0));

  const form = source.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  const dr = form?.lookupMaybe(PDFName.of('DR'), PDFDict);
  const da = form?.lookup(PDFName.of('DA'));
  return {
    roots: kept,
    resources:
      dr && kept.length > 0
        ? PDFObjectCopier.for(source.context, output.context).copy(dr)
        : undefined,
    appearance: da instanceof PDFString || da instanceof PDFHexString ? da : undefined,
  };
}

/**
 * Give `output` one form holding the fields of every source. A top-level name that an earlier
 * source already used gets a parent field `f<n>` (n = the source's position), so `total` from
 * the second file becomes `f2.total` and both stay fillable. XFA is never carried over.
 */
export function writeForm(output: PDFDocument, forms: readonly CopiedForm[]): void {
  const fields: PDFRef[] = [];
  const used = new Set<string>();
  const fonts = output.context.obj({});
  let appearance: PDFString | PDFHexString | undefined;

  forms.forEach((form, index) => {
    const clashing: PDFRef[] = [];
    const names: string[] = [];
    for (const root of form.roots) {
      const field = output.context.lookup(root);
      const name = field instanceof PDFDict ? fieldName(field) : undefined;
      if (name !== undefined && used.has(name)) clashing.push(root);
      else {
        fields.push(root);
        if (name !== undefined) names.push(name);
      }
    }
    if (clashing.length > 0) {
      let prefix = `f${index + 1}`;
      while (used.has(prefix) || names.includes(prefix)) prefix += '_';
      const parent = output.context.register(
        output.context.obj({ T: PDFHexString.fromText(prefix), Kids: clashing }),
      );
      for (const root of clashing) {
        const field = output.context.lookup(root);
        if (field instanceof PDFDict) field.set(PDFName.of('Parent'), parent);
      }
      fields.push(parent);
      names.push(prefix);
    }
    for (const name of names) used.add(name);

    const sourceFonts = form.resources?.lookupMaybe(PDFName.of('Font'), PDFDict);
    for (const [key, value] of sourceFonts?.entries() ?? []) {
      if (!fonts.has(key)) fonts.set(key, value);
    }
    appearance ??= form.appearance;
  });

  if (fields.length === 0) return;
  const acroForm = output.context.obj({
    Fields: fields,
    // Field values may be shown by appearances drawn for the source; let viewers redraw them.
    NeedAppearances: PDFBool.True,
    DR: { Font: fonts },
  });
  if (appearance) acroForm.set(PDFName.of('DA'), appearance);
  output.catalog.set(PDFName.of('AcroForm'), output.context.register(acroForm));
}

/** Cut the form's field tree down to the parts that end in one of `widgets` (ref keys). */
export function keepFieldsWithWidgets(doc: PDFDocument, widgets: ReadonlySet<string>): void {
  const acroForm = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  const fields = acroForm?.lookupMaybe(PDFName.of('Fields'), PDFArray);
  if (!acroForm || !fields) return;
  const kept = fields
    .asArray()
    .filter((root): root is PDFRef => root instanceof PDFRef && trim(doc, root, widgets, 0));
  acroForm.set(PDFName.of('Fields'), doc.context.obj(kept));
}
