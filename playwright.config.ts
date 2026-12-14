import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  testMatch: process.env.DBG ? '**/*.dbg.ts' : '**/*.spec.ts',
  timeout: 60_000,
  use: {
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    baseURL: 'http://localhost:5199',
    launchOptions: { args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199',
    reuseExistingServer: true,
    env: { NO_SSL: '1' },
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.02 } },
});
