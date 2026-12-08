import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';

/**
 * pdf.js settings that keep rendering inert: no XFA forms,
 * no system or CSS font faces (fonts are drawn as paths instead, which also keeps font parsing
 * away from the OS font stack), and no loading of anything but our own `/pdfjs/` assets.
 * Scripting needs a viewer-side sandbox we never create, so documents' JavaScript can't run.
 * pdf.js 6 no longer compiles fonts or functions with `eval`, and our CSP would block it anyway.
 */
export const SAFE_OPTIONS = {
  enableXfa: false,
  disableFontFace: true,
  useSystemFonts: false,
  useWorkerFetch: true,
  isOffscreenCanvasSupported: true,
  disableRange: true,
  disableStream: true,
  disableAutoFetch: true,
  stopAtErrors: false,
} as const satisfies DocumentInitParameters;

/** Where the self-hosted pdf.js assets (copied by `scripts/copy-pdfjs-assets.mjs`) live. */
export const ASSETS_PATH = '/pdfjs/';

/**
 * Options for `getDocument`. pdf.js needs absolute asset URLs; relative ones fail to load the
 * standard fonts from inside a worker.
 */
export function documentOptions(
  data: Uint8Array,
  origin: string,
  password?: string,
): DocumentInitParameters {
  const assets = new URL(ASSETS_PATH, origin).href;
  return {
    ...SAFE_OPTIONS,
    data,
    standardFontDataUrl: `${assets}standard_fonts/`,
    wasmUrl: `${assets}wasm/`,
    ...(password !== undefined && { password }),
  };
}
