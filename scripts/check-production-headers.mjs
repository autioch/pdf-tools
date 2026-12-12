// Fails when the live site's headers differ from netlify.toml: a Netlify setting or a build
// change could serve a weaker CSP without any test noticing. Run on a schedule
// (.github/workflows/production.yml). Usage: node scripts/check-production-headers.mjs [origin]
import { netlifyHeaders } from './netlify-headers.mjs';

const origin = process.argv[2] ?? 'https://pdf.jakub.page';
const rules = netlifyHeaders();
const site = rules.find((r) => r.path === '/*')?.values ?? {};

// Each exact path gets the site-wide rule plus its own; "/" checks the site-wide rule alone.
// Wildcard paths other than "/*" (hashed /_astro/ files) have no fixed URL to fetch.
const checks = [
  { path: '/', expected: site },
  ...rules
    .filter((r) => !r.path.includes('*'))
    .map((r) => ({ path: r.path, expected: { ...site, ...r.values } })),
];

let failures = 0;
for (const { path, expected } of checks) {
  const response = await fetch(origin + path, { redirect: 'manual' });
  if (response.status !== 200) {
    console.log(`FAIL ${path}: status ${response.status}`);
    failures += 1;
    continue;
  }
  for (const [name, value] of Object.entries(expected)) {
    const actual = response.headers.get(name);
    if (actual !== value) {
      console.log(
        `FAIL ${path} ${name}\n  expected: ${value}\n  actual:   ${actual ?? '(missing)'}`,
      );
      failures += 1;
    }
  }
}

console.log(
  failures
    ? `${failures} difference(s) between ${origin} and netlify.toml`
    : `ok   ${origin} serves the headers in netlify.toml (${checks.length} paths)`,
);
process.exitCode = failures ? 1 : 0;
