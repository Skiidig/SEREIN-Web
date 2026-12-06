import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4321);
const HOST = '127.0.0.1';
const baseURL = `http://${HOST}:${PORT}`;

/**
 * Browser verification runs against the production static build served by
 * `astro preview`, not the dev server, so that the verified artifact is the
 * same one produced by `npm run build`.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list']],
  // Kept out of `test-results/` root: Playwright clears its output directory at
  // the start of every run, and SER-VIS evidence must survive re-runs.
  outputDir: 'test-results/playwright',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], baseURL },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], baseURL } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], baseURL } },
  ],
  webServer: {
    command: `npm run preview -- --ignore-lock --port ${PORT} --host ${HOST}`,
    url: `${baseURL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});


