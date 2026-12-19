import { defineConfig } from '@playwright/test';

/**
 * Mobile layout regression tests (e2e/).
 *
 * Serves the production build with `vite preview` under the same base
 * path as GitHub Pages (/Punjabi-Deluxe-Saloon/), so what is tested is
 * what ships — including the generated per-track share pages.
 *
 * First run locally: `npx playwright install chromium`, then
 * `npm run test:e2e`.
 */
const PORT = 4173;
const BASE_PATH = process.env.BASE_PATH ?? '/Punjabi-Deluxe-Saloon/';
const BASE_URL = `http://localhost:${PORT}${BASE_PATH}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  // Keep test artifacts out of the repo tree.
  outputDir: '/tmp/punjabi-deluxe-saloon-playwright',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
