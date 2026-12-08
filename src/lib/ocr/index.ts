/**
 * Text recognition (OCR) with tesseract.js, self-hosted under `/ocr/` and loaded on first use.
 * The only module that may import `tesseract.js`.
 */
export { createTextRecognizer, type OcrLanguage, type TextRecognizer } from './recognizer';
