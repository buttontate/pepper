// playwright.config.ts
import { defineConfig } from '@playwright/test';

// The same production build is served twice: from a folder, as on GitHub Pages, and from the root of a host.
// `localhost`, not 127.0.0.1: Vite's preview server listens on localhost only. Each baseURL ends in a slash,
// and every test opens the app with page.goto('./'), never '/'.
const FOLDER = 'http://localhost:4317/pepper/';
const ROOT = 'http://localhost:4318/';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { browserName: 'chromium', baseURL: FOLDER, viewport: { width: 375, height: 667 } },
  projects: [
    { name: 'folder' },
    // Only the whole game and the reload are repeated from the root (spec 11.1 item 5).
    { name: 'root', testMatch: /game\.spec\.ts/, use: { baseURL: ROOT } },
  ],
  webServer: [
    { command: 'npm run preview:folder', url: FOLDER, reuseExistingServer: false },
    { command: 'npm run preview:root', url: ROOT, reuseExistingServer: false },
  ],
});
