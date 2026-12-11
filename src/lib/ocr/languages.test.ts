import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OCR_LANGUAGES, languageFor, type OcrLanguage } from './languages';

describe('OCR_LANGUAGES', () => {
  it('states the size of each language’s data as shipped', () => {
    for (const [code, { bytes }] of Object.entries(OCR_LANGUAGES)) {
      const file = `node_modules/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`;
      expect(statSync(file).size, code).toBe(bytes);
    }
  });
});

describe('languageFor', () => {
  it('picks the language of a locale, or English', () => {
    const cases: [string, OcrLanguage][] = [
      ['de-AT', 'deu'],
      ['fr', 'fra'],
      ['es-419', 'spa'],
      ['pl-PL', 'pol'],
      ['ja-JP', 'eng'],
      ['', 'eng'],
    ];
    for (const [locale, language] of cases) expect(languageFor(locale), locale).toBe(language);
  });
});
