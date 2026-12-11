// Astro integration: after the build, write dist/licenses.txt with the licence of everything the
// site ships. The minified bundles lose the notices MIT and Apache-2.0 ask us to keep, so they
// travel in this file instead. Vite's own `build.license` misses the worker bundles,
// which hold pdf-lib and pdf.js, hence this script.
import { readFile, writeFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';

const MODULES = new URL('../node_modules/', import.meta.url);

/** The packages the browser code is built from. Their dependencies are added by walking them. */
const ROOTS = [
  '@cantoo/pdf-lib',
  'pdfjs-dist',
  'utif',
  'tesseract.js',
  '@tesseract.js-data/eng',
  '@tesseract.js-data/fra',
  '@tesseract.js-data/deu',
  '@tesseract.js-data/pol',
  '@tesseract.js-data/spa',
];

/**
 * pdf-lib dependencies replaced by our own shims in the build (src/lib/pdf/shims/, see
 * docs/pdf-libraries.md). astro.config.mjs aliases them, so none of their code ships.
 */
export const SHIMMED = ['html-entities', 'culori', 'node-html-better-parser'];

/** Files the site serves that aren't npm code, with where their notice comes from. */
const ASSETS = [
  ['pdf.js standard fonts (Foxit)', 'pdfjs-dist/standard_fonts/LICENSE_FOXIT'],
  ['pdf.js standard fonts (Liberation Sans)', 'pdfjs-dist/standard_fonts/LICENSE_LIBERATION'],
  ['OpenJPEG image decoder', 'pdfjs-dist/wasm/LICENSE_OPENJPEG'],
  ['pdf.js OpenJPEG build', 'pdfjs-dist/wasm/LICENSE_PDFJS_OPENJPEG'],
  ['JBIG2 image decoder (PDFium)', 'pdfjs-dist/wasm/LICENSE_JBIG2'],
  ['pdf.js JBIG2 build', 'pdfjs-dist/wasm/LICENSE_PDFJS_JBIG2'],
  ['QCMS colour management', 'pdfjs-dist/wasm/LICENSE_QCMS'],
  ['pdf.js QCMS build', 'pdfjs-dist/wasm/LICENSE_PDFJS_QCMS'],
  ['Leptonica (image library inside the OCR engine)', '../scripts/licenses/leptonica.txt'],
];

const LANGUAGE_DATA = `Language data (eng, pol) for text recognition
From tesseract-ocr/tessdata_best (https://github.com/tesseract-ocr/tessdata_best), licensed under
the Apache License 2.0; its text is in the tesseract.js-core section above. The npm packages
that carry it (@tesseract.js-data/*) say MIT.`;

const LICENSE_FILE = /^licen[cs]e(\.(md|txt))?$/i;

async function readPackage(name) {
  const dir = new URL(`${name}/`, MODULES);
  const json = JSON.parse(await readFile(new URL('package.json', dir), 'utf8'));
  const file = readdirSync(dir).find((entry) => LICENSE_FILE.test(entry));
  const text = file ? (await readFile(new URL(file, dir), 'utf8')).trim() : null;
  return { name, version: json.version, license: json.license ?? 'not stated', text, json };
}

/**
 * The roots and every package they depend on (not dev or peer dependencies, not shimmed),
 * sorted by name.
 * Packages hoisted to the top of node_modules only: the lockfile has no nested copies of these.
 */
async function collectPackages(roots = ROOTS) {
  const seen = new Map();
  const queue = [...roots];
  while (queue.length > 0) {
    const name = queue.shift();
    if (name === undefined || seen.has(name) || SHIMMED.includes(name)) continue;
    const pkg = await readPackage(name);
    seen.set(name, pkg);
    queue.push(...Object.keys(pkg.json.dependencies ?? {}));
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const RULE = '-'.repeat(72);

/** The whole file: our licence, then each package, then the assets. */
async function renderLicenses(packages) {
  const own = (await readFile(new URL('../LICENSE', import.meta.url), 'utf8')).trim();
  const sections = [
    `Licenses of the software in pdf.jakub.page\n\nThe site itself (https://github.com/autioch/pdf-tools):\n\n${own}`,
    ...packages.map(
      (pkg) =>
        `${pkg.name} ${pkg.version} (${pkg.license})\n\n${pkg.text ?? 'The package has no license file.'}`,
    ),
    ...(await Promise.all(
      ASSETS.map(
        async ([label, path]) =>
          `${label}\n\n${(await readFile(new URL(path, MODULES), 'utf8')).trim()}`,
      ),
    )),
    LANGUAGE_DATA,
  ];
  return `${sections.join(`\n\n${RULE}\n\n`)}\n`;
}

/** @returns {import('astro').AstroIntegration} */
export function licenses() {
  return {
    name: 'licenses',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const packages = await collectPackages();
        await writeFile(new URL('licenses.txt', dir), await renderLicenses(packages));
        logger.info(`licenses.txt lists ${packages.length} packages`);
      },
    },
  };
}
