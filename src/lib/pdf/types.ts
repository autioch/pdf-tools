/** A named PDF input. `name` is used only for error messages. */
export interface PdfSource {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface PdfInfo {
  readonly pageCount: number;
}
