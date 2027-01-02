/** Languages whose data ships with the site (`scripts/copy-ocr-assets.mjs`). */
export type OcrLanguage = 'eng' | 'fra' | 'deu' | 'pol' | 'spa';

/**
 * Each language's name in the interface and the size of its data download, in bytes (checked
 * against the packages by a test). Listed in the order the interface shows them.
 */
export const OCR_LANGUAGES: Readonly<Record<OcrLanguage, { name: string; bytes: number }>> = {
  eng: { name: 'English', bytes: 2_952_873 },
  fra: { name: 'French', bytes: 707_406 },
  deu: { name: 'German', bytes: 1_333_102 },
  pol: { name: 'Polish', bytes: 2_642_356 },
  spa: { name: 'Spanish', bytes: 2_100_190 },
};

/** Whether a value, such as a select's, names one of the offered languages. */
export const isOcrLanguage = (value: string): value is OcrLanguage => value in OCR_LANGUAGES;

const BY_LOCALE: Readonly<Record<string, OcrLanguage>> = {
  de: 'deu',
  en: 'eng',
  es: 'spa',
  fr: 'fra',
  pl: 'pol',
};

/** The language of a locale such as "de-AT", if we can read it; English otherwise. */
export const languageFor = (locale: string): OcrLanguage =>
  BY_LOCALE[locale.toLowerCase().split('-')[0] ?? ''] ?? 'eng';
