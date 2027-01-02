import { PDFDocument } from '@cantoo/pdf-lib';
import { devices } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import { makePng } from '../src/lib/pdf/test-utils';
import { expect, openDetails, pdfFile, test } from './fixtures';

const TOUCH_TARGET = 44;

/** Width the page scrolls sideways by; 0 when everything fits. */
const sideways = (page: Page) =>
  page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));

/**
 * Visible controls smaller than a fingertip. A checkbox or radio counts by its label, which is
 * what a finger hits. Links inside a sentence are left out: WCAG exempts inline targets.
 */
const smallTargets = (page: Page) =>
  page.evaluate((min) => {
    const found: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>(
      'button, select, input, a, summary',
    )) {
      if (element.matches('input[type="file"]') || element.closest('p')) continue;
      if (element.getClientRects().length === 0) continue;
      const target = element.matches('input[type="checkbox"], input[type="radio"]')
        ? (element.closest('label') ?? element)
        : element;
      const { width, height } = target.getBoundingClientRect();
      if (width < min || height < min) {
        const name = element.getAttribute('aria-label') ?? target.textContent?.trim() ?? '';
        found.push(`${element.tagName.toLowerCase()} "${name}" ${width}×${height}`);
      }
    }
    return found;
  }, TOUCH_TARGET);

/** One page that is only an image, like a scan. */
async function scannedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(makePng(1200, 1200, 0x20));
  doc.addPage([200, 200]).drawImage(image, { x: 0, y: 0, width: 200, height: 200 });
  return Buffer.from(await doc.save());
}

/**
 * A screenshot for people to look at, from Chromium only: in WebKit, Playwright adds a <style>
 * tag to the page for every screenshot, which the CSP rightly refuses (a console error).
 */
const screenshot = async (page: Page, testInfo: TestInfo, name: string) => {
  if (testInfo.project.name !== 'chromium') return;
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
};

test.describe('small touch screen (320 × 640)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test('fits the width and has finger-sized controls', async ({ page }, testInfo) => {
    await page.goto('/');
    expect(await sideways(page)).toBe(0);
    expect(await smallTargets(page)).toEqual([]);

    await page
      .locator('[data-ref="input"]')
      .setInputFiles([
        await pdfFile('a-long-file-name-without-any-spaces-in-it-2026.pdf', 3),
        await pdfFile('b.pdf', 1),
        { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(makePng(600, 800)) },
        { name: 'scan.pdf', mimeType: 'application/pdf', buffer: await scannedPdf() },
      ]);
    await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(4);
    await openDetails(page, 'scan.pdf');
    await page.getByLabel('Make the text searchable: scan.pdf').check();
    await openDetails(page, 'b.pdf');
    await page.getByRole('button', { name: 'Show pages: b.pdf' }).click();
    await expect(page.getByRole('checkbox', { name: /Page 1/ })).toBeVisible();
    await page.getByLabel('Separate PDFs in a ZIP').check();
    await expect(page.getByLabel('How to split: b.pdf')).toBeVisible();
    await page.getByLabel('Make it smaller').check();
    await page.getByRole('button', { name: 'Remove: b.pdf' }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();

    expect(await sideways(page)).toBe(0);
    expect(await smallTargets(page)).toEqual([]);
    await screenshot(page, testInfo, 'files-320');
  });
});

test.describe('phone', () => {
  // Firefox has no mobile emulation (isMobile).
  test.skip(({ browserName }) => browserName === 'firefox');
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 13'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test('picks files with the system file picker', async ({ page }, testInfo) => {
    await page.goto('/');
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByText('or click to choose files').tap(),
    ]);
    await chooser.setFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
    await expect(page.getByText('2 files · 3 pages')).toBeVisible();
    expect(await sideways(page)).toBe(0);
    expect(await smallTargets(page)).toEqual([]);
    await screenshot(page, testInfo, 'files-iphone');
  });
});
