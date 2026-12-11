/** A page (1-based) of an open document. */
export interface PageRef {
  readonly id: string;
  readonly page: number;
}

/** A page to draw in a comparison, or only a label where there is none. */
export interface LabeledPage {
  readonly page?: PageRef | undefined;
  readonly label: string;
}

/** Requests the renderer worker understands, keyed by operation. */
export interface RenderOperations {
  /** Load a document and keep it in memory under `id` until `release`. */
  open: {
    input: { id: string; bytes: Uint8Array; password?: string | undefined };
    output: { pageCount: number };
  };
  /**
   * Draw one page (1-based) of an open document, `width` device pixels wide, or at `scale`
   * device pixels per PDF point when `width` is 0.
   */
  render: {
    input: { id: string; page: number; width: number; scale?: number | undefined };
    output: ImageBitmap;
  };
  /**
   * Draw one page (1-based) at `scale` device pixels per PDF point, turned `rotation` degrees
   * clockwise on top of its own rotation, on white, and encode it as JPEG or PNG.
   */
  image: {
    input: {
      id: string;
      page: number;
      scale: number;
      rotation: number;
      type: 'image/jpeg' | 'image/png';
    };
    output: Uint8Array;
  };
  /**
   * A page's text (1-based) as plain text: lines, spaces for gaps, blank lines between
   * paragraphs, read as the page shows turned `rotation` degrees clockwise.
   */
  layout: { input: { id: string; page: number; rotation: number }; output: string };
  /** A page's text (1-based), without whitespace, for comparing with another file's. */
  text: { input: { id: string; page: number }; output: string };
  /**
   * Draw two pages at `scale` and count the pixels that differ; null when the pages aren't the
   * same size.
   */
  difference: {
    input: { a: PageRef; b: PageRef; scale: number };
    output: number | null;
  };
  /**
   * Draw `a` and `b` side by side at `scale`, each under its label, with what changed on `b`
   * marked red, as a JPEG. A side left out stays empty, under its label.
   */
  comparison: {
    input: { a: LabeledPage; b: LabeledPage; scale: number };
    output: Uint8Array;
  };
  /** Draw every page of an open document small and list (1-based) the ones that look blank. */
  blankPages: { input: { id: string }; output: number[] };
  release: { input: { id: string }; output: undefined };
}

export type RenderOperationName = keyof RenderOperations;

export interface RenderRequest<K extends RenderOperationName = RenderOperationName> {
  readonly id: number;
  readonly op: K;
  readonly input: RenderOperations[K]['input'];
}

export type RenderResponse =
  | { readonly id: number; readonly ok: true; readonly output: unknown }
  | { readonly id: number; readonly ok: false; readonly message: string };
