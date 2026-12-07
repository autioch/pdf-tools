import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    // Optional: point at a preinstalled Chromium (e.g. in sandboxes without `playwright install`).
    ...(process.env['PLAYWRIGHT_CHROMIUM_PATH'] && {
      launchOptions: { executablePath: process.env['PLAYWRIGHT_CHROMIUM_PATH'] },
    }),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Tests the production build, served with production headers (CSP).
    command: `node scripts/serve-dist.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
  },
});
