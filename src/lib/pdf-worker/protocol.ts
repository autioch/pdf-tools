import type {
  ImageFit,
  ImageSource,
  MergeOptions,
  MergeProgress,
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

/** Requests the worker understands, keyed by operation, with the progress each one reports. */
export interface Operations {
  inspect: { input: PdfSource; output: PdfInfo; progress: never };
  report: { input: PdfSource; output: PdfReport; progress: never };
  merge: {
    input: { sources: MergeSource[]; options?: MergeOptions };
    output: MergeResult;
    progress: MergeProgress;
  };
  split: { input: SplitInput; output: SplitResult; progress: never };
  image: { input: ImageSource; output: Uint8Array; progress: never };
  tiff: { input: TiffSource; output: Uint8Array; progress: never };
  textLayer: { input: TextLayerInput; output: Uint8Array; progress: never };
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

/** Sent any number of times before the final response for the same `id`. */
export interface ProgressMessage {
  readonly id: number;
  readonly progress: unknown;
}

export type Response =
  | { readonly id: number; readonly ok: true; readonly output: unknown }
  | { readonly id: number; readonly ok: false; readonly error: SerializedError };

/** Posted once when the worker's script has loaded, so a later crash isn't taken for a failed load. */
export interface ReadyMessage {
  readonly ready: true;
}

export type WorkerMessage = Response | ProgressMessage | ReadyMessage;
