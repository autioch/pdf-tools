// Serve dist/ with the same headers as production (parsed from netlify.toml),
// so tests catch CSP violations. Usage: node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const port = Number(process.argv[2] ?? 4321);

/** Extract `Key = "value"` pairs from the `for = "/*"` headers block of netlify.toml. */
function productionHeaders() {
  const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  const block = toml.split('[[headers]]').find((b) => b.includes('for = "/*"')) ?? '';
  return Object.fromEntries(
    [...block.matchAll(/^\s*([\w-]+)\s*=\s*"([^"]*)"\s*$/gm)]
      .filter(([, k]) => k !== 'for')
      .map(([, k, v]) => [k, v]),
  );
}

const headers = productionHeaders();
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let file = normalize(join(root, pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    // Netlify answers a missing path with 404.html and status 404.
    const notFound = join(root, '404.html');
    if (!existsSync(notFound)) return res.writeHead(404).end();
    res.writeHead(404, { ...headers, 'Content-Type': types['.html'] });
    return createReadStream(notFound).pipe(res);
  }
  res.writeHead(200, {
    ...headers,
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
  });
  createReadStream(file).pipe(res);
});
// Node closes an idle keep-alive connection after 5 s. A browser that sends its next request
// on that connection just as it closes can wait until the test times out (seen once in WebKit
// on page.goto), so idle connections stay open longer than any test.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 121_000;
server.listen(port, () => console.log(`Serving dist/ on http://localhost:${port}`));
