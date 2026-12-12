// The `[[headers]]` rules of netlify.toml, for the local server (serve-dist.mjs) and the
// production check (check-production-headers.mjs). Only the shapes netlify.toml uses:
// `for = "/path"` and `Key = "value"` on one line each.
import { readFileSync } from 'node:fs';

/** @returns {{ path: string, values: Record<string, string> }[]} */
export function netlifyHeaders() {
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  return toml
    .split('[[headers]]')
    .slice(1)
    .map((block) => {
      const pairs = [...block.matchAll(/^\s*([\w-]+)\s*=\s*"([^"]*)"\s*$/gm)].map(([, k, v]) => [
        k ?? '',
        v ?? '',
      ]);
      const path = pairs.find(([k]) => k === 'for')?.[1] ?? '';
      return { path, values: Object.fromEntries(pairs.filter(([k]) => k !== 'for')) };
    });
}
