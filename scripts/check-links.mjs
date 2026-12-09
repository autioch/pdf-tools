// Checks every link and resource in dist/'s pages. Internal ones (files and #anchors) must
// exist in the build: no network, so it runs on every build. With --external it also asks each
// outside URL whether it still answers; that runs weekly (links.yml), not on pull requests.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DIST, htmlFiles } from './dist-files.mjs';

const SITE = 'https://pdf.jakub.page';
const external = process.argv.includes('--external');

/** href and src values in our own built HTML (Astro writes attributes in double quotes). */
const links = (html) => [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
const ids = (html) => new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((match) => match[1]));
const decode = (value) => value.replaceAll('&amp;', '&');

/** The file in dist/ that serves `path`, as Netlify would: /x/ and /x both mean /x/index.html. */
function servedFile(path) {
  const candidates = path.endsWith('/')
    ? [join(path, 'index.html')]
    : [path, join(path, 'index.html')];
  return candidates
    .map((candidate) => join(DIST, candidate))
    .find((file) => existsSync(file) && statSync(file).isFile());
}

const problems = [];
const outside = new Map();
for (const file of htmlFiles()) {
  const html = readFileSync(file, 'utf8');
  const page = '/' + file.slice(file.indexOf('dist/') + 5).replace(/index\.html$/, '');
  for (const raw of links(html)) {
    const link = decode(raw);
    if (/^(mailto|tel|data):/.test(link)) continue;
    const url = new URL(link, SITE + page);
    if (url.origin !== SITE) {
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        outside.set(url.href, [...(outside.get(url.href) ?? []), file]);
      } else {
        problems.push(`${file}: ${link}: unexpected link type`);
      }
      continue;
    }
    const target = servedFile(decodeURIComponent(url.pathname));
    if (!target) {
      problems.push(`${file}: ${link}: no such file in dist/`);
      continue;
    }
    const anchor = decodeURIComponent(url.hash.slice(1));
    if (anchor && target.endsWith('.html') && !ids(readFileSync(target, 'utf8')).has(anchor)) {
      problems.push(`${file}: ${link}: no element with id "${anchor}"`);
    }
  }
}

if (external) {
  for (const [url, files] of outside) {
    try {
      // Some servers refuse HEAD; ask again with GET before calling the link broken.
      let response = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok)
        response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000) });
      // 401, 403 and 429 mean the server is there but turns robots away (Adobe does): note it.
      if ([401, 403, 429].includes(response.status)) {
        console.warn(`note ${files[0]}: ${url}: HTTP ${response.status} (refuses robots?)`);
      } else if (!response.ok) {
        problems.push(`${files[0]}: ${url}: HTTP ${response.status}`);
      }
    } catch (error) {
      problems.push(`${files[0]}: ${url}: ${error.cause?.code ?? error.message}`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const checked = external
  ? `, ${outside.size} outside URLs answer`
  : ` (${outside.size} outside URLs not checked)`;
console.log(`ok   links: every internal link and anchor in dist/ exists${checked}`);
