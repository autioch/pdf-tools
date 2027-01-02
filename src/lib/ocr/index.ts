/**
 * Text recognition (OCR) with tesseract.js, self-hosted under `/ocr/` and loaded on first use.
 * The only module that may import `tesseract.js`.
 */
export { createTextRecognizer, type TextRecognizer } from './recognizer';

/**
 * The languages text recognition reads, with their names and download sizes; a check for
 * one; and the language for a locale such as "de-AT" (English when there is none).
 */
export { OCR_LANGUAGES, isOcrLanguage, languageFor, type OcrLanguage } from './languages';

/**
 * Which languages work offline (their files are in the service worker's cache), and loading
 * languages once so they will.
 */
export { keepLanguages, languagesOnDevice } from './on-device';
