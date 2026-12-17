import { defineConfig } from '@playwright/test';

// Install the browser once with `npx playwright install chromium`, or point
// PLAYWRIGHT_CHROMIUM_PATH at an existing Chromium / headless shell binary.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    acceptDownloads: true,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
