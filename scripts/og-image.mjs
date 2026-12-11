// Render public/og-image.png (the Open Graph preview, 1200×630) from scripts/og-image.svg with
// Playwright's Chromium. Run by hand after changing the SVG: node scripts/og-image.mjs. The
// output is committed. The text uses Inter if installed, so render on a machine that has it.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync(new URL('og-image.svg', import.meta.url), 'utf8');
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
    : {},
);
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
await page.screenshot({ path: new URL('../public/og-image.png', import.meta.url).pathname });
await browser.close();
console.log('public/og-image.png');
