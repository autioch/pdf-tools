import { existsSync } from 'node:fs';
import { defineConfig, devices, firefox, webkit } from '@playwright/test';

const PORT = 4321;

// CI installs all three engines; a sandbox may have only Chromium, so skip what isn't there.
const installed = (browser: typeof firefox): boolean => existsSync(browser.executablePath());

export default defineConfig({
  testDir: 'e2e',
  // The first version's specs for areas the new tool hasn't rebuilt yet (BACKLOG.md).
  testIgnore: 'v1/**',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional: a preinstalled Chromium (e.g. in sandboxes without `playwright install`).
        ...(process.env['PLAYWRIGHT_CHROMIUM_PATH'] && {
          launchOptions: { executablePath: process.env['PLAYWRIGHT_CHROMIUM_PATH'] },
        }),
      },
    },
    ...(installed(firefox) ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'] } }] : []),
    ...(installed(webkit) ? [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }] : []),
  ],
  webServer: {
    // Tests the production build, served with production headers (CSP).
    command: `node scripts/serve-dist.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
  },
});
