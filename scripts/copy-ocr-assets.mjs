// Copy the tesseract.js files that OCR fetches at run time (its worker, the WebAssembly engine,
// language data) into public/ocr/, so they're served from our own origin. Runs before
// dev/build; the output is git-ignored.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const modules = new URL('../node_modules/', import.meta.url);
const to = new URL('../public/ocr/', import.meta.url);

/** The worker picks one engine build by browser support; all of them use the LSTM model. */
const ENGINES = ['relaxedsimd-lstm', 'simd-lstm', 'lstm'];
/** Language data: the "best_int" models, accurate and still fast. */
const LANGUAGES = ['eng', 'fra', 'deu', 'pol', 'spa'];

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
const copy = (path, name = path.split('/').pop()) =>
  cpSync(new URL(path, modules), new URL(name, to));

copy('tesseract.js/dist/worker.min.js');
copy('tesseract.js/LICENSE.md', 'LICENSE-tesseract.js.md');
copy('tesseract.js-core/LICENSE', 'LICENSE-tesseract.js-core');
for (const engine of ENGINES) copy(`tesseract.js-core/tesseract-core-${engine}.wasm.js`);
for (const lang of LANGUAGES) {
  copy(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`);
}
