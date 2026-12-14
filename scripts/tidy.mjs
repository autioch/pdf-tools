// The cleanup pass (`npm run tidy`, CLAUDE.md § Cleanup pass): every check that finds work for a
// cleanup, in one numbered list. Run it, fix what it lists, run it again. Two kinds:
//   fix    — the gate's checks (knip, check-dupes); `verify` fails on them too.
//   judge  — near misses a person decides on: shorter duplicates, long files, lint exceptions,
//            TODOs, bundles close to their budget, and docs that drift: history, plans or dates
//            outside CHANGELOG.md and BACKLOG.md, broken paths, files over their length.
// A judged finding that should stay goes into scripts/tidy-accepted.json with the reason; it is
// then counted, not listed. An accepted entry that no longer matches anything is listed, so the
// file doesn't rot. A cleanup that finds something by hand adds a check here.
//   node scripts/tidy.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

/** Files over this many lines are worth a look: "small files, one responsibility each". */
const LONG_FILE = 400;
/** A bundle using more than this share of its budget is listed. */
const BUDGET_SHARE = 0.95;

const findings = [];
/** @param {'fix' | 'judge'} kind @param {string} key stable id, matched by the accepted list */
function report(kind, key, detail = '') {
  findings.push({ kind, key, detail });
}

function files(dir, ext) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return files(join(dir, e.name), ext);
    return e.name.endsWith(ext) ? [join(dir, e.name)] : [];
  });
}

function run(command, args) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}`.trim() };
}

// ── fix: the gate's checks ──────────────────────────────────────────────────────────────────────

const knip = run('npx', ['knip', '--no-progress']);
if (!knip.ok) report('fix', 'knip: unused code or packages', knip.output);

const dupes = run('node', ['scripts/check-dupes.mjs', '--all']);
const [found = '', near = ''] = dupes.output.split('\nWorth a look (not a failure):\n').reverse();
if (!dupes.ok)
  report('fix', 'check-dupes: duplicates to extract', found.split('\n').slice(1).join('\n'));

// D21: no "100%" claims in what visitors read (the built pages, llms.txt, the manifest).
const visible = [...files('dist', '.html'), 'dist/llms.txt', 'dist/manifest.webmanifest'];
for (const file of visible) {
  const text = readFileSync(file, 'utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]*>/g, ' ');
  if (/100\s?%/.test(text)) report('fix', `"100%" claim: ${file}`, 'D21: state the fact instead');
}

// ── judge ───────────────────────────────────────────────────────────────────────────────────────

// check-dupes --all: each near miss starts at an unindented line, its places indented below.
for (const block of (dupes.ok ? found : near).split(/\n(?=\S)/).filter((b) => /^\w+:/.test(b))) {
  if (block.startsWith('Duplication:') || block.startsWith('No duplicates')) continue;
  const [head = '', ...places] = block.split('\n');
  // The key names the files, not the lines, so an accepted entry survives edits around it.
  const where = [...new Set(places.map((p) => p.trim().replace(/:\d.*$/, '')))].join(' & ');
  const kind = head.replace(/ in \d+ places.*$/, '');
  report('judge', `${kind}: ${where}`, places.map((p) => p.trim()).join('\n'));
}

const sources = [...files('src', '.ts'), ...files('src', '.astro'), ...files('scripts', '.mjs')];
for (const file of sources.filter((f) => !f.endsWith('.test.ts'))) {
  const lines = readFileSync(file, 'utf8').split('\n');
  if (lines.length > LONG_FILE) report('judge', `long file: ${file}`, `${lines.length} lines`);
  lines.forEach((line, index) => {
    if (file === 'scripts/tidy.mjs') return;
    const rule = /(eslint-disable\S*\s+[\w/@-]+|@ts-ignore|@ts-expect-error)/.exec(line)?.[1];
    if (rule) report('judge', `lint exception: ${file} ${rule}`, `line ${index + 1}`);
    if (/\b(TODO|FIXME|XXX|HACK)\b/.test(line)) {
      report('judge', `todo: ${file}:${index + 1}`, line.trim());
    }
  });
}

// Docs (CLAUDE.md § Conventions, Docs): what is true now and why. CHANGELOG.md is history by
// design; BACKLOG.md is the one place for plans and deadlines.
const DOC_LINES = { 'CLAUDE.md': 220 };
const DOC_MAX_LINES = 300;
const HISTORY =
  /\b(used to|previously|formerly|no longer|so far|nowadays|turned out|was (?:added|removed|changed|replaced|done|decided|fixed)|(?:done|answered|measured|compared|decided) on \d)/gi;
const PLANS = /\b(for now|at the moment|currently|coming soon|in the future|later on|not yet)\b/gi;
const DATE = /\b20\d\d-\d\d-\d\d\b/g;
const docs = run('git', ['ls-files', '*.md'])
  .output.split('\n')
  .filter((f) => f && f !== 'CHANGELOG.md');
for (const doc of docs) {
  const text = readFileSync(doc, 'utf8');
  const lines = text.split('\n');
  const limit = DOC_LINES[doc] ?? DOC_MAX_LINES;
  if (lines.length > limit)
    report('judge', `doc length: ${doc}`, `${lines.length} lines, limit ${limit}`);
  lines.forEach((line, index) => {
    const patterns = doc === 'BACKLOG.md' ? [HISTORY] : [HISTORY, PLANS, DATE];
    for (const pattern of patterns) {
      for (const [phrase] of line.matchAll(pattern)) {
        report(
          'judge',
          `doc wording: ${doc} "${phrase.toLowerCase()}"`,
          `line ${index + 1}: ${line.trim()}`,
        );
      }
    }
  });
  // Paths and relative links that no longer resolve.
  const dir = doc.includes('/') ? doc.slice(0, doc.lastIndexOf('/') + 1) : '';
  const named = [...text.matchAll(/`((?:src|scripts|e2e|docs|public|\.github)\/[\w./-]+)`/g)].map(
    (m) => m[1] ?? '',
  );
  const linked = [...text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)].map((m) =>
    join(dir, m[1] ?? ''),
  );
  for (const path of [...named, ...linked]) {
    if (!existsSync(path.replace(/\/$/, '')) && !/^public\/(pdfjs|ocr)/.test(path)) {
      report('judge', `doc path: ${doc} names ${path}`, 'missing; update or remove the reference');
    }
  }
}

// Budgets: only with a build to measure.
if (existsSync('dist')) {
  const size = run('node', ['scripts/check-bundle-size.mjs']);
  for (const [, name = '', used = '', budget = ''] of size.output.matchAll(
    /^\S+\s+(.+?): ([\d.]+) KB \/ ([\d.]+) KB/gm,
  )) {
    if (Number(used) > Number(budget) * BUDGET_SHARE) {
      report(
        'judge',
        `budget: ${name.replace(/-[\w]{8}\.js/, '.js')}`,
        `${used} of ${budget} KB gzip`,
      );
    }
  }
} else {
  console.log('No dist/: bundle budgets not checked (npm run build first).');
}

// ── report ──────────────────────────────────────────────────────────────────────────────────────

const accepted = JSON.parse(readFileSync('scripts/tidy-accepted.json', 'utf8'));
const used = new Set();
const open = findings.filter((f) => {
  const entry = accepted.find((a) => f.kind === 'judge' && a.key === f.key);
  if (entry) used.add(entry);
  return !entry;
});
for (const entry of accepted.filter((a) => !used.has(a))) {
  open.push({
    kind: 'fix',
    key: `stale accepted entry: ${entry.key}`,
    detail: 'remove it from scripts/tidy-accepted.json',
  });
}

open.forEach((f, i) => {
  console.log(
    `${i + 1}. [${f.kind}] ${f.key}${f.detail ? `\n   ${f.detail.split('\n').join('\n   ')}` : ''}`,
  );
});
const fixes = open.filter((f) => f.kind === 'fix').length;
console.log(
  `\n${open.length} finding(s): ${fixes} to fix, ${open.length - fixes} to judge; ${used.size} accepted (scripts/tidy-accepted.json).`,
);
process.exit(fixes > 0 ? 1 : 0);
