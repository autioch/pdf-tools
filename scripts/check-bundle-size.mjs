// Fail the build when shipped assets exceed their gzip budgets.
// Usage: node scripts/check-bundle-size.mjs  (after `astro build`)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ASSETS = new URL('../dist/_astro/', import.meta.url).pathname;
const KB = 1024;

const isWorker = (f) => /^(worker|render-worker|pdf\.worker)/.test(f);
/** tesseract.js's client, imported only when someone turns on text recognition. */
const isOcr = (f) => f.startsWith('tesseract');
/** The result report's view, loaded after the first save. */
const isReport = (f) => f.startsWith('report-view');
/** Signature and stamp fields and image handling, loaded once someone adds one. */
const isStamp = (f) => f.startsWith('stamp-');
/** "Compare": the comparisons and the report, loaded when the mode is chosen. */
const isCompare = (f) => f.startsWith('comparer');
/** "Text (.txt)": reading the pages' text, loaded when a text file is first saved. */
const isText = (f) => f.startsWith('text-file');
/** The footer's list of OCR languages kept offline, loaded when someone opens it. */
const isOcrOffline = (f) => f.startsWith('ocr-offline');
/** The TIFF decoder, which the PDF worker imports only when someone adds a TIFF file. */
const isTiff = (f) => f.startsWith('tiff');

/** Budgets in gzip bytes. Workers are lazy-loaded, so they get a separate, larger budget each. */
const BUDGETS = {
  'main-thread JS (total)': {
    match: (f) =>
      f.endsWith('.js') &&
      !isWorker(f) &&
      !isOcr(f) &&
      !isTiff(f) &&
      !isReport(f) &&
      !isStamp(f) &&
      !isCompare(f) &&
      !isText(f) &&
      !isOcrOffline(f),
    total: true,
    // 28 KB: the page order reads "blank", the margin fields show from the start, "Compare"
    // fills its table cells and status line on every render, and the tool and the footer now
    // share a chunk (both load parts of @lib/ocr). Signature fields, images, comparing, text
    // files and the footer's OCR list load lazily.
    max: 28 * KB,
  },
  'CSS (total)': { match: (f) => f.endsWith('.css'), total: true, max: 10 * KB },
  'each worker': {
    match: (f) => f.startsWith('worker') && f.endsWith('.js'),
    total: false,
    // 260 KB: @cantoo/pdf-lib (maintained fork) bundles SVG/XFA helpers we can't tree-shake.
    max: 260 * KB,
  },
  // Its worker and engine are served from /ocr/ and fetched on first use, outside the bundle.
  'OCR client (lazy)': { match: isOcr, total: true, max: 10 * KB },
  'result report (lazy)': { match: isReport, total: true, max: 3 * KB },
  'signature or stamp (lazy)': { match: isStamp, total: true, max: 5 * KB },
  'compare (lazy)': { match: isCompare, total: true, max: 3 * KB },
  'text file (lazy)': { match: isText, total: true, max: 2 * KB },
  'OCR languages offline (lazy)': { match: isOcrOffline, total: true, max: 2 * KB },
  'TIFF decoder (lazy, in the PDF worker)': { match: isTiff, total: true, max: 40 * KB },
  // pdf.js: our worker plus pdf.js's own worker, which it starts (or runs in-thread) from it.
  'page renderer (total)': {
    match: (f) => f.startsWith('render-worker') || f.startsWith('pdf.worker'),
    total: true,
    max: 550 * KB,
  },
};

const files = readdirSync(ASSETS).map((name) => ({
  name,
  gzip: gzipSync(readFileSync(join(ASSETS, name)), { level: 9 }).length,
}));
const fmt = (bytes) => `${(bytes / KB).toFixed(1)} KB`;

let failed = false;
for (const [label, { match, total, max }] of Object.entries(BUDGETS)) {
  const matched = files.filter((f) => match(f.name));
  const checks = total
    ? [{ name: label, gzip: matched.reduce((sum, f) => sum + f.gzip, 0) }]
    : matched.map((f) => ({ name: `${label}: ${f.name}`, gzip: f.gzip }));
  for (const { name, gzip } of checks) {
    const ok = gzip <= max;
    failed ||= !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${fmt(gzip)} / ${fmt(max)} gzip`);
  }
}

if (failed) {
  console.error(
    '\nBundle budget exceeded. Shrink the code or, if justified, raise the budget in this file.',
  );
  process.exit(1);
}
