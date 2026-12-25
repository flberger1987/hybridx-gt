import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PW_PORT) || 4173;   // PW_PORT: another project holds 4173

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  webServer: {
    command: `node tests/serve.mjs ${PORT}`,
    env: { PHONE_PORT: String(PORT + 1000), PHONE_BIND: '127.0.0.1' },   // no open door in the network during tests
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    // iPhone 13 landscape, but always run on chromium (hasTouch + isMobile)
    ...devices['iPhone 13 landscape'],
    locale: 'de-DE',                                   // the texts in the tests are German; other languages: lang.spec.js
    defaultBrowserType: 'chromium',
    browserName: 'chromium',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
