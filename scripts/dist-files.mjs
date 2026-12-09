import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The built site. */
export const DIST = fileURLToPath(new URL('../dist/', import.meta.url));

/** Every HTML page in dist/, as paths relative to the working directory. */
export function htmlFiles() {
  return readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.html'))
    .map((path) => relative(process.cwd(), join(DIST, path)))
    .sort();
}
