// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

/*
 * Module boundaries — see CLAUDE.md "Architecture".
 * Each module is imported only through its public index (`@lib/pdf`, `@shared`, …),
 * and lower layers never depend on higher ones.
 */
const rules = {
  deepImport: {
    group: [
      '@lib/*/*',
      '@shared/*',
      '@features/*/*',
      '**/lib/**',
      '**/shared/**',
      '**/features/**',
    ],
    message: 'Import modules through their public index (e.g. @lib/pdf), not internal files.',
  },
  pdfLib: {
    group: ['@cantoo/pdf-lib', '@cantoo/pdf-lib/*', 'pdf-lib', 'pdf-lib/*'],
    message: 'pdf-lib may only be used inside src/lib/pdf (the adapter layer).',
  },
  pdfJs: {
    group: ['pdfjs-dist', 'pdfjs-dist/*'],
    message: 'pdf.js may only be used inside src/lib/pdf-render.',
  },
  tesseract: {
    group: ['tesseract.js', 'tesseract.js/*'],
    message: 'tesseract.js may only be used inside src/lib/ocr.',
  },
  utif: {
    group: ['utif'],
    message: 'utif may only be used inside src/lib/tiff.',
  },
  heavyPdf: {
    group: ['@lib/pdf'],
    allowTypeImports: true,
    message: '@lib/pdf pulls pdf-lib into the bundle. Use @lib/pdf-worker (type imports are fine).',
  },
  notFeatures: {
    group: ['@features/*', '@components/*', '@layouts/*'],
    message: 'Layer violation: lib/shared must not depend on features or UI.',
  },
  notLib: {
    group: ['@lib/*'],
    message: 'Layer violation: shared must not depend on lib.',
  },
};

/**
 * @param {Array<keyof typeof rules>} names
 * @returns {import('eslint').Linter.RulesRecord}
 */
const restrict = (...names) => ({
  'no-restricted-imports': ['error', { patterns: names.map((name) => rules[name]) }],
});

export default defineConfig(
  { ignores: ['dist/', '.astro/', 'node_modules/', 'public/pdfjs/', 'public/ocr/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...astro.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      // Strings never become HTML: textContent and <template> clones only. This stands in for
      // Trusted Types in the CSP (D33).
      'no-restricted-properties': [
        'error',
        ...[
          'innerHTML',
          'outerHTML',
          'insertAdjacentHTML',
          'setHTMLUnsafe',
          'createContextualFragment',
        ].map((property) => ({
          property,
          message: 'Use textContent or a <template> clone (D33).',
        })),
        ...['write', 'writeln'].map((property) => ({
          object: 'document',
          property,
          message: 'Use textContent or a <template> clone (D33).',
        })),
      ],
      ...restrict('deepImport', 'utif', 'tesseract', 'pdfLib', 'pdfJs', 'heavyPdf'),
    },
  },
  {
    files: ['src/shared/**'],
    rules: restrict('deepImport', 'utif', 'tesseract', 'pdfLib', 'pdfJs', 'notLib', 'notFeatures'),
  },
  {
    files: ['src/lib/**'],
    rules: restrict(
      'deepImport',
      'utif',
      'tesseract',
      'pdfLib',
      'pdfJs',
      'heavyPdf',
      'notFeatures',
    ),
  },
  {
    files: ['src/lib/pdf/**'],
    rules: restrict('deepImport', 'utif', 'tesseract', 'pdfJs', 'notFeatures'),
  },
  {
    files: ['src/lib/pdf-render/**'],
    rules: restrict('deepImport', 'utif', 'tesseract', 'pdfLib', 'heavyPdf', 'notFeatures'),
  },
  {
    files: ['src/lib/ocr/**'],
    rules: restrict('deepImport', 'utif', 'pdfLib', 'pdfJs', 'heavyPdf', 'notFeatures'),
  },
  {
    files: ['src/lib/pdf-worker/worker.ts'],
    rules: restrict('deepImport', 'utif', 'tesseract', 'pdfLib', 'pdfJs', 'notFeatures'),
  },
  {
    files: ['src/lib/tiff/**'],
    rules: restrict('deepImport', 'tesseract', 'pdfLib', 'pdfJs', 'heavyPdf', 'notFeatures'),
  },
  {
    files: ['*.config.{js,mjs,ts}', 'scripts/**', 'e2e/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  // E2E tests run in Node and may use pdf-lib to build fixtures and inspect output.
  { files: ['e2e/**'], rules: restrict() },
  // The corpus checks read our output with pdf.js and qpdf: code that isn't ours, in Node only.
  {
    files: ['src/lib/pdf/testing/**', 'src/lib/pdf/corpus.test.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: restrict('deepImport', 'utif', 'tesseract', 'notFeatures'),
  },
);
