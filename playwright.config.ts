// playwright.config.ts
import { defineConfig } from '@playwright/test';

// The same production build is served twice: from a folder, as on GitHub Pages, and from the root of a host.
// `localhost`, not 127.0.0.1: Vite's preview server listens on localhost only. Each baseURL ends in a slash,
// and every test opens the app with page.goto('./'), never '/'.
const FOLDER = 'http://localhost:4317/pepper/';
const ROOT = 'http://localhost:4318/';

/** Spec files that have a project of their own, and so are kept out of `folder` and `root`. */
const OWN_PROJECT = [/install\.spec\.ts/, /updates\.spec\.ts/];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { browserName: 'chromium', baseURL: FOLDER, viewport: { width: 375, height: 667 } },
  projects: [
    { name: 'folder', testIgnore: OWN_PROJECT },
    // Only what spec 11.1 asks to see from a root as well: the whole game, the manifest and (Task 7) offline play.
    {
      name: 'root',
      testMatch: [/game\.spec\.ts/, /manifest\.spec\.ts/, /offline\.spec\.ts/],
      testIgnore: OWN_PROJECT,
      use: { baseURL: ROOT },
    },
    // Chromium's own check of the manifest needs the full browser, not the headless shell. Each test starts and
    // stops a whole browser, which can take half a minute on a busy machine: hence the longer limit.
    { name: 'install', testMatch: /install\.spec\.ts/, timeout: 120_000, use: { channel: 'chromium' } },
    // Two builds of the app and a server of the tests' own. One test at a time: they share its port.
    // The longer limit is for the test that starts and stops a whole browser twice.
    {
      name: 'updates',
      testMatch: /updates\.spec\.ts/,
      timeout: 120_000,
      fullyParallel: false,
      use: { baseURL: 'http://localhost:4319/pepper/' },
    },
  ],
  webServer: [
    { command: 'npm run preview:folder', url: FOLDER, reuseExistingServer: false },
    { command: 'npm run preview:root', url: ROOT, reuseExistingServer: false },
  ],
});
