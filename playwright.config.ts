import { defineConfig } from '@playwright/test'

import { BASE_URL } from './tests/e2e/state'

/**
 * End-to-end smoke test: every page, opened as each kind of visitor, in a real browser, against
 * the built app on its own database (tests/e2e/serve.mjs). `npm run test:e2e`.
 *
 * Uses the installed Microsoft Edge. E2E_CHANNEL changes it (CI uses "chromium").
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 30_000,
  use: {
    baseURL: BASE_URL,
    channel: process.env.E2E_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: `${BASE_URL}/terms`,
    // A build and the seed come first.
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
