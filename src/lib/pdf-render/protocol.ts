/** Requests the renderer worker understands, keyed by operation. */
export interface RenderOperations {
  /** Load a document and keep it in memory under `id` until `release`. */
  open: {
    input: { id: string; bytes: Uint8Array; password?: string | undefined };
    output: { pageCount: number };
  };
  /** Draw one page (1-based) of an open document, `width` device pixels wide. */
  render: { input: { id: string; page: number; width: number }; output: ImageBitmap };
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
