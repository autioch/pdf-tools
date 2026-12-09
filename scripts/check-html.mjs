// Validates every page in dist/ with the Nu HTML Checker (vnu-jar, needs Java). Any error or
// warning fails, so the markup stays as clean as it is now. Run after `npm run build`.
import { execFileSync } from 'node:child_process';
import vnu from 'vnu-jar';
import { htmlFiles } from './dist-files.mjs';

const files = htmlFiles();
let report;
try {
  report = execFileSync('java', ['-jar', String(vnu), '--format', 'json', '--stdout', ...files], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (error) {
  // vnu exits with 1 when it finds errors; the report is still on stdout.
  report = error.stdout;
  if (!report) throw error;
}

const messages = JSON.parse(report).messages;
for (const { type, subType, url, lastLine, message } of messages) {
  console.error(
    `${url.replace(/^file:.*?dist\//, 'dist/')}:${lastLine}: ${subType ?? type}: ${message}`,
  );
}
if (messages.length > 0) process.exit(1);
console.log(`ok   HTML: ${files.length} pages valid (Nu HTML Checker)`);
