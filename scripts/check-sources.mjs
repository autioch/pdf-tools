// Where the build's code comes from (docs/supply-chain.md):
// - every package in package-lock.json from the npm registry over https, with a sha512 hash, so
//   `npm ci` can't be pointed at another host or a git URL unnoticed (what lockfile-lint checks,
//   without its dependencies);
// - every GitHub Action pinned to a full commit SHA, since a tag can be moved.
import { readdirSync, readFileSync } from 'node:fs';

const REGISTRY = 'https://registry.npmjs.org/';
const root = new URL('../', import.meta.url);
const problems = [];

const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8'));
for (const [path, entry] of Object.entries(lock.packages ?? {})) {
  // The root project, workspace links and files bundled inside another package's tarball
  // have no download of their own.
  if (path === '' || entry.link || entry.inBundle) continue;
  if (!entry.resolved?.startsWith(REGISTRY)) {
    problems.push(`package-lock.json ${path}: resolved from ${entry.resolved ?? 'nowhere'}`);
  }
  if (!entry.integrity?.startsWith('sha512-')) {
    problems.push(`package-lock.json ${path}: no sha512 integrity hash`);
  }
}

const workflows = new URL('.github/workflows/', root);
for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
  const lines = readFileSync(new URL(file, workflows), 'utf8').split('\n');
  for (const [index, line] of lines.entries()) {
    const action = /^\s*(?:-\s+)?uses:\s*([^\s#]+)/.exec(line)?.[1];
    // Local actions (./…) and container images (docker://…) aren't fetched by tag.
    if (!action || action.startsWith('./') || action.startsWith('docker://')) continue;
    if (!/@[0-9a-f]{40}$/.test(action)) {
      problems.push(
        `.github/workflows/${file}:${index + 1}: ${action} isn't pinned to a commit SHA`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('ok   sources: packages from the npm registry with sha512, actions pinned by SHA');
