// Gate step (`npm run dupes`, in `verify`), offline, on src/ and scripts/ (from autioch/tinctures):
// duplication a person would extract (less code, less sent to the browser). Four kinds, each
// reported with where to look:
//   1. CSS — rules in the same @-context with the same declarations (three or more): one rule, or
//      one class, should draw them. With --all also rules that share most of their declarations.
//   2. Markup — the same element structure (tags, static classes, attribute names; text and values
//      aside) written in more than one place in the templates: a component waiting to be made.
//   3. Code — the same run of statements in more than one place in the scripts.
//   4. Components — an Astro component's prop no call site passes (dead weight); with --all also a
//      prop every call site passes the same literal (a constant, not a prop).
// Exits 1 on 1–4; --all adds the near misses (rules sharing most declarations, shorter runs of
// code, smaller markup repeats, constant props) as a list to look at, never a failure.
//   node scripts/check-dupes.mjs [--all]
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';

/** Every file under `dir` ending in `ext`, recursively. */
function files(dir, ext) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) {
      return files(join(dir, e.name), ext);
    }
    return e.name.endsWith(ext) ? [join(dir, e.name)] : [];
  });
}

const ALL = process.argv.includes('--all');
const MIN_DECLARATIONS = 3;
const NEAR_SHARED = 4;
const NEAR_RATIO = 0.6;
// Form controls and prose sections repeat 3–4 elements by design; 5+ is a component to make.
const MIN_NODES = 5;
const NEAR_NODES = 3;
const MIN_LINES = 6;
const NEAR_LINES = 4;

const problems = [];
const notes = [];

// ── 1. CSS ──────────────────────────────────────────────────────────────────────────────────────

/** Every rule block of a stylesheet: its selector chain, @-context, line and own declarations. */
function cssRules(file) {
  // Comments blanked, newlines kept, so lines still count.
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) =>
    c.replace(/[^\n]/g, ' '),
  );
  const rules = [];
  const stack = [];
  let buffer = '';
  let line = 1;
  let startLine = 1;
  let parens = 0;
  let quote = '';
  function declaration() {
    const decl = buffer.trim().replace(/\s+/g, ' ');
    const top = stack.at(-1);
    if (decl && top) {
      const colon = decl.indexOf(':');
      top.decls.push(
        `${decl.slice(0, colon).trim().toLowerCase()}: ${decl.slice(colon + 1).trim()}`,
      );
    }
    buffer = '';
  }
  for (const c of text) {
    if (c === '\n') {
      line += 1;
    }
    if (quote) {
      buffer += c;
      quote = c === quote ? '' : quote;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(') {
      parens += 1;
    } else if (c === ')') {
      parens -= 1;
    }
    if (c === '{' && parens === 0) {
      stack.push({ prelude: buffer.trim().replace(/\s+/g, ' '), line: startLine, decls: [] });
      buffer = '';
    } else if (c === ';' && parens === 0) {
      declaration();
    } else if (c === '}' && parens === 0) {
      declaration();
      const block = stack.pop();
      const chain = [...stack.map((b) => b.prelude), block?.prelude ?? ''];
      if (block && block.decls.length > 0 && !chain.some((p) => p.startsWith('@keyframes'))) {
        rules.push({
          file,
          line: block.line,
          selector: chain.filter((p) => !p.startsWith('@')).join(' » '),
          context: chain.filter((p) => p.startsWith('@')).join(' » '),
          decls: [...new Set(block.decls)].sort(),
        });
      }
    } else {
      if (!buffer.trim() && c.trim()) {
        startLine = line;
      }
      buffer += c;
    }
  }
  return rules;
}

const rules = files('src', '.css').flatMap(cssRules);
function where(r) {
  return `${r.file}:${r.line}  ${r.selector}${r.context ? `  (${r.context})` : ''}`;
}

const bySet = new Map();
for (const rule of rules.filter((r) => r.decls.length >= MIN_DECLARATIONS)) {
  const key = `${rule.context}|${rule.decls.join(';')}`;
  bySet.set(key, [...(bySet.get(key) ?? []), rule]);
}
for (const group of bySet.values()) {
  if (group.length > 1) {
    problems.push(
      `CSS: the same ${group[0]?.decls.length} declarations in ${group.length} rules — one rule should draw them:\n` +
        group.map((r) => `    ${where(r)}`).join('\n'),
    );
  }
}

if (ALL) {
  for (const [i, a] of rules.entries()) {
    for (const b of rules.slice(i + 1)) {
      if (a.context !== b.context || a.decls.join() === b.decls.join()) {
        continue;
      }
      const shared = a.decls.filter((d) => b.decls.includes(d));
      const ratio = shared.length / Math.min(a.decls.length, b.decls.length);
      if (shared.length >= NEAR_SHARED && ratio >= NEAR_RATIO) {
        notes.push(
          `CSS: ${shared.length} declarations shared (${Math.round(ratio * 100)} % of the smaller rule):\n` +
            `    ${where(a)}\n    ${where(b)}\n      ${shared.join('; ')}`,
        );
      }
    }
  }
}

// ── 2. Markup ───────────────────────────────────────────────────────────────────────────────────

const VOID = new Set([
  'area',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'wbr',
]);

/** A template's element tree: tag, static classes, attribute names, children, line. */
function elements(file) {
  const source = readFileSync(file, 'utf8');
  const fence = source.startsWith('---') ? source.indexOf('\n---', 3) + 4 : 0;
  const text = source.slice(fence);
  const firstLine = source.slice(0, fence).split('\n').length;
  const root = { tag: '#root', children: [] };
  const stack = [root];
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt === -1) {
      break;
    }
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt);
      i = end === -1 ? text.length : end + 3;
      continue;
    }
    const closing = text[lt + 1] === '/';
    const name = /^[A-Za-z][\w.:-]*/.exec(text.slice(lt + (closing ? 2 : 1)))?.[0];
    if (!name) {
      i = lt + 1;
      continue;
    }
    // The tag runs to the first > outside quotes and {expressions}.
    let j = lt + name.length + 1;
    let depth = 0;
    let quote = '';
    for (; j < text.length; j += 1) {
      const c = text[j];
      if (quote) {
        quote = c === quote ? '' : quote;
      } else if (c === '"' || c === "'" || c === '`') {
        quote = c;
      } else if (c === '{') {
        depth += 1;
      } else if (c === '}') {
        depth -= 1;
      } else if (c === '>' && depth === 0) {
        break;
      }
    }
    const inside = text.slice(lt + name.length + (closing ? 2 : 1), j);
    i = j + 1;
    if (closing) {
      const at = stack.findLastIndex((n) => n.tag === name);
      if (at > 0) {
        stack.length = at;
      }
      continue;
    }
    const classes =
      /\sclass="([^"]*)"/.exec(inside)?.[1]?.split(/\s+/).filter(Boolean).sort() ?? [];
    // Attribute names only: values ("…", '…', {…}) blanked first.
    const bare = inside
      .replace(/"[^"]*"|'[^']*'/g, '""')
      .replace(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{}');
    const attrs = [...bare.matchAll(/\s([\w:@.-]+)(?==|\s|\/|$)/g)]
      .map((m) => m[1])
      .filter((a) => a !== 'class')
      .sort();
    const node = {
      tag: name,
      raw: /^[A-Z]/.test(name) ? inside : '',
      classes,
      attrs,
      children: [],
      line: firstLine + text.slice(0, lt).split('\n').length - 1,
      file,
    };
    stack.at(-1)?.children.push(node);
    const selfClosing = inside.trimEnd().endsWith('/');
    if ((name === 'script' || name === 'style') && !selfClosing) {
      const end = text.indexOf(`</${name}>`, i);
      i = end === -1 ? text.length : end + name.length + 3;
    } else if (!selfClosing && !VOID.has(name)) {
      stack.push(node);
    }
  }
  return root.children;
}

/** Each subtree's signature and size, depth first. */
function walk(node, out) {
  const kids = node.children.map((child) => walk(child, out));
  const signature = `${node.tag}${node.classes.map((c) => `.${c}`).join('')}[${node.attrs.join(',')}](${kids.map((k) => k.signature).join(',')})`;
  const size = 1 + kids.reduce((n, k) => n + k.size, 0);
  const styled =
    node.classes.length > 0 ||
    node.tag === 'svg' ||
    /^[A-Z]/.test(node.tag) ||
    kids.some((k) => k.styled);
  const entry = { node, signature, size, styled, kids };
  out.push(entry);
  return entry;
}

const subtrees = files('src', '.astro').flatMap((file) => {
  const out = [];
  elements(file).forEach((n) => walk(n, out));
  return out;
});
const bySignature = new Map();
// Content pages are prose: two lists of steps, or two sections that each hold a list and a
// paragraph, share a shape, not code.
const PROSE_WRAPPERS = new Set(['ContentSection']);
const PROSE_TAGS = new Set(['p', 'ul', 'ol', 'li', 'a', 'strong', 'em', 'code', 'kbd', 'br']);
const prose = (t) => PROSE_TAGS.has(t.node.tag) && t.kids.every(prose);
for (const s of subtrees.filter(
  (t) =>
    t.size >= (ALL ? NEAR_NODES : MIN_NODES) &&
    t.styled &&
    !PROSE_WRAPPERS.has(t.node.tag) &&
    !prose(t),
)) {
  bySignature.set(s.signature, [...(bySignature.get(s.signature) ?? []), s]);
}
// Largest first; a repeat inside a larger reported repeat is not reported again.
const covered = new Set();
function cover(entry) {
  covered.add(entry);
  entry.kids.forEach(cover);
}
for (const group of [...bySignature.values()].sort(
  (a, b) => (b[0]?.size ?? 0) - (a[0]?.size ?? 0),
)) {
  const fresh = group.filter((s) => !covered.has(s));
  if (fresh.length > 1) {
    fresh.forEach(cover);
    const first = fresh[0]?.node;
    ((fresh[0]?.size ?? 0) >= MIN_NODES ? problems : notes).push(
      `Markup: the same ${fresh[0]?.size}-element structure <${first?.tag}${first?.classes.length ? ` class="${first.classes.join(' ')}"` : ''}> in ${fresh.length} places — a component, or one loop:\n` +
        fresh.map((s) => `    ${s.node.file}:${s.node.line}`).join('\n'),
    );
  }
}

// ── 3. Code ─────────────────────────────────────────────────────────────────────────────────────

/**
 * A script's statements: trimmed lines that carry code — no blank, comment, import or lone bracket,
 * and no parameter list of a signature split over lines (two functions taking the same arguments
 * aren't the same code).
 */
function statements(file) {
  let text = readFileSync(file, 'utf8');
  if (file.endsWith('.astro')) {
    text = text.startsWith('---') ? text.slice(3, text.indexOf('\n---', 3)) : '';
  }
  let signature = false;
  return text
    .split('\n')
    .map((code, index) => ({ code: code.trim(), line: index + 1 }))
    .filter(({ code }) => {
      if (/\bfunction\b[^(]*\($/.test(code)) {
        signature = true;
        return false;
      }
      if (signature) {
        signature = !code.startsWith(')');
        return false;
      }
      return /\w.*\w/.test(code) && !/^(\/\/|\/\*|\*|import |export \{|\} from )/.test(code);
    });
}

const scripts = [
  ...files('src', '.ts'),
  ...files('src', '.astro'),
  ...files('scripts', '.mjs'),
].filter((f) => !f.endsWith('.test.ts'));
/** Repeated runs of `size` statements, merged per set of places. */
function repeats(size) {
  const windows = new Map();
  for (const file of scripts) {
    const lines = statements(file);
    for (let k = 0; k + size <= lines.length; k += 1) {
      const run = lines.slice(k, k + size);
      const key = run.map((l) => l.code).join('\n');
      windows.set(key, [
        ...(windows.get(key) ?? []),
        { file, from: run[0]?.line, to: run.at(-1)?.line },
      ]);
    }
  }
  // Overlapping windows of one repeat merge into one report per pair of places.
  const clones = new Map();
  for (const places of windows.values()) {
    if (places.length < 2) {
      continue;
    }
    const id = places.map((p) => p.file).join(' & ');
    const known = clones.get(id) ?? places.map((p) => ({ ...p }));
    places.forEach((p, n) => {
      const k = known[n];
      if (k && p.file === k.file) {
        k.from = Math.min(k.from ?? p.from, p.from);
        k.to = Math.max(k.to ?? p.to, p.to);
      }
    });
    clones.set(id, known);
  }
  return [...clones.values()];
}
function show(places) {
  return places.map((p) => `    ${p.file}:${p.from}–${p.to}`).join('\n');
}
const clones = repeats(MIN_LINES);
for (const places of clones) {
  problems.push(
    `Code: the same ${MIN_LINES}+ statements in ${places.length} places — one function:\n${show(places)}`,
  );
}
if (ALL) {
  const big = new Set(clones.map((places) => places.map((p) => p.file).join()));
  for (const places of repeats(NEAR_LINES).filter((p) => !big.has(p.map((q) => q.file).join()))) {
    notes.push(
      `Code: the same ${NEAR_LINES}+ statements in ${places.length} places:\n${show(places)}`,
    );
  }
}

// ── 4. Components ───────────────────────────────────────────────────────────────────────────────

/** A component's props: `name` or `name?` from its frontmatter's `interface Props`. */
function props(file) {
  const body = /interface Props \{\n([\s\S]*?)\n\}/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
  return [...body.matchAll(/^ {2}(\w+)(\?)?:/gm)].map((m) => ({
    name: m[1],
    optional: Boolean(m[2]),
  }));
}
const astro = files('src', '.astro');
const calls = new Map(astro.map((f) => [f, []]));
for (const file of astro) {
  const source = readFileSync(file, 'utf8');
  const imported = new Map(
    [...source.matchAll(/import (\w+) from '(\.[^']+\.astro)'/g)].map((m) => [
      m[1],
      join(dirname(file), m[2] ?? ''),
    ]),
  );
  function visit(node) {
    const target = imported.get(node.tag);
    if (target && calls.has(target)) {
      calls.get(target)?.push(node);
    }
    node.children.forEach(visit);
  }
  elements(file).forEach(visit);
}
for (const [file, sites] of calls) {
  if (sites.length === 0) {
    continue;
  }
  for (const prop of props(file)) {
    const values = sites
      .filter((n) => !/\{\.\.\./.test(n.raw))
      .map((n) =>
        new RegExp(
          `(?:^|\\s)${prop.name}(?:=("[^"]*"|\\{(?:[^{}]|\\{[^{}]*\\})*\\}))?(?=\\s|/|$)`,
        ).exec(n.raw),
      )
      .map((m) => (m ? (m[1] ?? 'true') : undefined));
    if (values.length === sites.length && values.every((v) => v === undefined)) {
      problems.push(
        `Component: ${file} takes \`${prop.name}\`, but no call site passes it — drop it:\n    ${sites.map((n) => `${n.file}:${n.line}`).join('\n    ')}`,
      );
    } else if (
      ALL &&
      sites.length > 1 &&
      values.every((v) => v !== undefined && v === values[0]) &&
      /^["t]/.test(values[0] ?? '')
    ) {
      notes.push(
        `Component: every call to ${file} passes ${prop.name}=${values[0]} — a constant, not a prop:\n    ${sites.map((n) => `${n.file}:${n.line}`).join('\n    ')}`,
      );
    }
  }
}

// ── Report ──────────────────────────────────────────────────────────────────────────────────────

console.log(
  `Duplication: ${rules.length} CSS rules, ${subtrees.length} template elements, ${scripts.length} scripts read.`,
);
if (notes.length > 0) {
  console.log(`\nWorth a look (not a failure):\n${notes.join('\n')}`);
}
if (problems.length > 0) {
  console.error(`\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('No duplicates to extract.');
