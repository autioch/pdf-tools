// Render the PNG icons from public/favicon.svg with Playwright's Chromium (no image library
// needed). Run by hand after changing the favicon: node scripts/icons.mjs. The output is
// committed.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
// iOS rounds the corners itself, and maskable icons are cropped to any shape: both want a
// square background. The document shape already sits inside the maskable safe zone (the
// central circle of 80% width), so only the corners change.
const square = svg.replace(/ rx="[\d.]+"/, '');

const ICONS = [
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
];

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
    : {},
);
for (const { file, size } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${square}`,
  );
  await page.screenshot({ path: new URL(`../public/${file}`, import.meta.url).pathname });
  await page.close();
  console.log(`public/${file}`);
}
await browser.close();
