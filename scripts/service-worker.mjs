// Astro integration: after the build, compile src/lib/offline/service-worker.ts to dist/sw.js
// with the list of files to precache.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SOURCE = new URL('../src/lib/offline/service-worker.ts', import.meta.url);

/** Every file of the build that the page needs: the HTML, its assets and the manifest. */
async function precacheList(dist) {
  const assets = await readdir(new URL('_astro/', dist));
  return [
    '/',
    '/favicon.svg',
    '/manifest.webmanifest',
    ...assets.sort().map((f) => `/_astro/${f}`),
  ];
}

/** Every file under `dir`, recursively, sorted, as paths relative to `dist`. */
async function filesUnder(dist, dir) {
  const entries = await readdir(new URL(dir, dist), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(fileURLToPath(dist).length))
    .sort();
}

/** A short hash of the files under /pdfjs/ and /ocr/, and of the response headers. */
async function assetsVersion(dist) {
  const hash = createHash('sha256');
  hash.update(await readFile(new URL('../netlify.toml', import.meta.url)));
  for (const dir of ['pdfjs/', 'ocr/']) {
    for (const file of await filesUnder(dist, dir)) {
      hash.update(file).update(await readFile(new URL(file, dist)));
    }
  }
  return hash.digest('hex').slice(0, 12);
}

/** @returns {import('astro').AstroIntegration} */
export function serviceWorker() {
  return {
    name: 'service-worker',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const files = await precacheList(dir);
        const hash = createHash('sha256');
        // Headers live in netlify.toml: a change there alone must replace the cached responses.
        hash.update(await readFile(new URL('../netlify.toml', import.meta.url)));
        for (const file of files) {
          const path = file === '/' ? 'index.html' : file.slice(1);
          hash.update(file).update(await readFile(new URL(path, dir)));
        }
        const source = await readFile(SOURCE, 'utf8');
        const { outputText } = ts.transpileModule(source, {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
          fileName: fileURLToPath(SOURCE),
        });
        const code = outputText
          .replace(/^export \{\};\s*$/m, '')
          .replace(/\bPRECACHE\b/g, JSON.stringify(files))
          .replace(/\bASSETS_VERSION\b/g, JSON.stringify(await assetsVersion(dir)))
          .replace(/\bVERSION\b/g, JSON.stringify(hash.digest('hex').slice(0, 12)));
        await writeFile(new URL('sw.js', dir), code);
        logger.info(`sw.js precaches ${files.length} files`);
      },
    },
  };
}
