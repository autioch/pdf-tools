/** A page (1-based) of an open document. */
export interface PageRef {
  readonly id: string;
  readonly page: number;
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
