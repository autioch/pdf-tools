// Copy the pdf.js files that the page renderer fetches at run time (standard fonts, image
// decoders) into public/pdfjs/, so they're served from our own origin. Runs before dev/build;
// the output is git-ignored.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const from = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const to = new URL('../public/pdfjs/', import.meta.url);

// The QuickJS files are the document-scripting sandbox, which we never enable.
const SKIP = /^quickjs|LICENSE_(PDFJS_)?QUICKJS/;

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(new URL('LICENSE', from), new URL('LICENSE', to));
cpSync(new URL('standard_fonts/', from), new URL('standard_fonts/', to), { recursive: true });
cpSync(new URL('wasm/', from), new URL('wasm/', to), {
  recursive: true,
  filter: (source) => !SKIP.test(source.split('/').pop() ?? ''),
});
