import { OCR_LANGUAGES, type OcrLanguage } from './languages';
import type { TextRecognizer } from './recognizer';

/** The engine builds the worker may pick; one of them is enough. */
const ENGINES = ['relaxedsimd-lstm', 'simd-lstm', 'lstm'].map(
  (engine) => `tesseract-core-${engine}.wasm.js`,
);

/**
 * The languages whose data and engine the service worker keeps, so text recognition works
 * offline in them. Empty without a cache to look in.
 */
export async function languagesOnDevice(base = '/ocr/'): Promise<Set<OcrLanguage>> {
  if (!('caches' in globalThis)) return new Set();
  const kept = async (file: string) => (await caches.match(`${base}${file}`)) !== undefined;
  const engine =
    (await kept('worker.min.js')) && (await Promise.all(ENGINES.map(kept))).some(Boolean);
  if (!engine) return new Set();
  const languages = Object.keys(OCR_LANGUAGES) as OcrLanguage[];
  const found = await Promise.all(languages.map((language) => kept(`${language}.traineddata.gz`)));
  return new Set(languages.filter((_, index) => found[index]));
}

/**
 * Load each language once, in order, so its files pass through the service worker and stay
 * cached; `onLanguage` is told before each. Stops the engine afterwards.
 */
export async function keepLanguages(
  recognizer: TextRecognizer,
  languages: readonly OcrLanguage[],
  onLanguage: (language: OcrLanguage) => void = () => undefined,
): Promise<void> {
  try {
    for (const language of languages) {
      onLanguage(language);
      await recognizer.prepare(language);
    }
  } finally {
    recognizer.terminate();
  }
}
