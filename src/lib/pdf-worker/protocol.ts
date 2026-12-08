import type {
  MergeOptions,
  MergeResult,
  MergeSource,
  PdfErrorCode,
  PdfInfo,
  PdfSource,
} from '@lib/pdf';

/** Requests the worker understands, keyed by operation. */
export interface Operations {
  inspect: { input: PdfSource; output: PdfInfo };
  merge: { input: { sources: MergeSource[]; options?: MergeOptions }; output: MergeResult };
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
