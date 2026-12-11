import type {
  ImageFit,
  ImageSource,
  MergeOptions,
  MergeResult,
  MergeSource,
  PdfErrorCode,
  PdfInfo,
  PdfReport,
  PdfSource,
  SplitInput,
  SplitResult,
  TextLayerInput,
} from '@lib/pdf';

/** A TIFF file to turn into a PDF, one page per page of the file. */
export interface TiffSource {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly fit: ImageFit;
}

/** Requests the worker understands, keyed by operation. */
export interface Operations {
  inspect: { input: PdfSource; output: PdfInfo };
  report: { input: PdfSource; output: PdfReport };
  /**
   * A merge in three steps, so the main thread sends one file at a time and the worker frees
   * each after copying its pages: start (drops any merge left unfinished), add each source in
   * order, then finish, which saves. Only one merge runs per worker.
   */
  mergeStart: { input: { options?: MergeOptions }; output: undefined };
  mergeAdd: { input: MergeSource; output: undefined };
  mergeFinish: { input: Record<string, never>; output: MergeResult };
  split: { input: SplitInput; output: SplitResult };
  image: { input: ImageSource; output: Uint8Array };
  tiff: { input: TiffSource; output: Uint8Array };
  textLayer: { input: TextLayerInput; output: Uint8Array };
}

export type OperationName = keyof Operations;

export interface Request<K extends OperationName = OperationName> {
  readonly id: number;
  readonly op: K;
  readonly input: Operations[K]['input'];
}

export interface SerializedError {
  readonly message: string;
  readonly code?: PdfErrorCode | undefined;
  readonly source?: string | undefined;
}

export type Response =
  | { readonly id: number; readonly ok: true; readonly output: unknown }
  | { readonly id: number; readonly ok: false; readonly error: SerializedError };

/** Posted once when the worker's script has loaded, so a later crash isn't taken for a failed load. */
export interface ReadyMessage {
  readonly ready: true;
}

export type WorkerMessage = Response | ReadyMessage;
