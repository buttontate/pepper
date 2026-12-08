# Pepper Home Screen, Offline and Updates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the finished game a progressive web app (PWA): it can be saved to a home screen with its own icon, plays with no connection, takes new versions without ever interrupting a hand, shows one plain line on a browser that is too old, and is proved by automated checks to keep to the oldest supported browsers.

**Architecture:** A Vite plugin writes the web app manifest and a service worker (a script the browser keeps and runs for the app, here used to store every file) at build time. Everything this plan adds to the running app lives in `src/pwa/` as small modules that receive the browser through their arguments, so each is unit-tested with fakes; one file, `register.ts`, joins them to the real browser, and `src/main.tsx` hands them to plan 3's controller and Home screen through the seams plan 3 left. A short script written inside `index.html` decides, before any of the app loads, whether the browser is new enough.

**Tech Stack:** `vite-plugin-pwa` 2.0.0 (which brings Workbox 7.4.1), `@vite-pwa/assets-generator` 2.0.0, `eslint-plugin-compat` 7.0.2, `stylelint` 18.2.0 with `stylelint-no-unsupported-browser-features` 8.1.2, `es-check` 9.9.1, `acorn` 8.19.0, Playwright 1.65.2 (from plan 3), and Playwright 1.19.2 in a folder of its own for the oldest browser engines. All are development dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`. This plan implements section 3 (the supported-devices line), 8.4 (the build floor and its automated check), 9.1, 9.2, 9.3, the persistent-storage request of 9.4, 9.6, and 11.1 items 5 (the offline part), 6, 7 and 9. It also carries item 10's scan to the three things it puts on screen that plan 3's scan cannot reach: the "too old" line, Home with its notes, and the "Add to home screen" button.

**Plan 4 of 5.** Plans 1 to 3 must be finished: `npm run check` and `npm run e2e` pass. Plan 5 (the release) runs what this plan produces: `npm run check:floor`, the browser tests, and the folder `old-browsers/`.

## Global Constraints

- Git: the repository's local identity is already set to the owner's personal account, `buttontate`. Never change git configuration, never pass `--author`, never push, and never create a remote. Nothing is published by this plan.
- This plan adds no runtime dependency. Every package it adds is a development dependency at the exact version named in Tech Stack. The service worker's client library reaches the app through the plugin and is bundled by the build.
- Everything under `src/` must run on Chrome 100 and Safari 15.4. It is type-checked against the ES2022 library: no `toSorted`, no `findLast`, no `Object.groupBy`, no top-level `await`, no regular-expression lookbehind. `structuredClone` is allowed.
- The floor: Chrome 100, Safari 15.4 and iOS 15.4 come from spec section 3, which asks only for "current" Edge and Firefox. Edge 100 and Firefox 115 are this plan's choice, because the tools need a number. The floor is written in three places: `build.target` in `vite.config.ts`, `.browserslistrc`, and the gate in `index.html`. The first two must agree in full. The gate must agree with them for Chrome and Safari. For Firefox it is looser, and that is accepted: Firefox 104 to 114 pass it (Task 9, Step 2).
- Vite's `base` stays `'./'`. The manifest's `start_url` and `scope` are `'./'` and it has no `id`. Nothing may rely on an absolute path, so that one build works from `https://buttontate.github.io/<repository>/` and from the root of a domain.
- All of an account's GitHub Pages sites share one origin (spec 8.2). The cache name starts with `pepper`. This plan adds one storage key, `pepper:switched`, and it is in `sessionStorage`: it lives for one reload of one tab.
- Nothing leaves the device (spec 9.6): no analytics, and no font, script or picture from another host.
- Words on screen are fixed by this plan and the spec. The offline line is `Ready to play offline`. The four home-screen notes and the label of the one button are spec 9.1's, word for word. The "too old" line is `This browser is too old to play Pepper. Please update it, or open this page in a current version of Chrome, Edge, Firefox or Safari.`
- The player is never asked anything about an update, and the home-screen note never nags: no pop-up, no badge, on Home only.
- No file under `src/pwa/` except `register.ts` imports the plugin's virtual module or touches `window`, `document` or `navigator` at the top level, and none reads `__APP_VERSION__`. Unit tests do not read `vite.config.ts`, so anything else would not run under `npm test`.
- Unit tests sit beside the code as `*.test.ts` (Node) and `*.test.tsx` (jsdom). Browser tests are `e2e/*.spec.ts`, open the app with `page.goto('./')`, never `'/'`, and run against the production build. A test that pins a spec rule names it in its title, for example `(9.3)`.
- Ports: plan 3's two preview servers use 4317 (the folder `/pepper/`) and 4318 (the root). This plan's update tests start their own server on 4319, and the old-browser script its own on 4320.
- Start a server through an npm script or from Node code, never by typing a `vite` command with `--base /pepper/` into Git Bash: on Windows, Git Bash rewrites an argument that begins with a slash into a file path.
- The test code in this plan is written for reading and its lines are long. Before every commit run `npm run format`, then `npm run check`.

## Review Focus

Five things most likely to hurt a player that sections 8.4 and 9 of the spec do not spell out. Each is pinned by a test in the task named.

1. **A new version arrives while the app is open in two tabs.** The tab that reaches a safe point switches; the other must not be reloaded in the middle of its hand, and must switch at its own next safe point. Pinned in Task 3 (unit) and Task 8 (two real tabs).
2. **The connection is lost half way through the first download.** Home must not say "Ready to play offline", and the next visit must finish the job and only then say it. Pinned in Task 8. That the app still plays meanwhile, with no stored copy, is pinned by the control test in Task 7.
3. **A phone has dropped the offline files but kept the saved game** (spec 9.2). With a connection the app loads again, the game is exactly where it was, and the files are stored afresh. Pinned in Task 7.
4. **An old browser passes the five-feature gate and then fails on something else.** The player sees the "too old" line, never a blank page. Pinned in Task 2.
5. **An iPad that reports itself as a Mac.** It gets the iPhone and iPad note, not the Mac one, and a Mac gets the Mac one. Pinned in Task 4.

## File Structure

```
index.html              modify: icon links, theme colour, the "too old" gate
vite.config.ts          modify: the PWA plugin (manifest, service worker), build.target
package.json            modify: development dependencies; scripts lint:css, check:floor
playwright.config.ts    modify: the list OWN_PROJECT, projects install and updates
eslint.config.js        modify: browser features newer than the floor
tsconfig.app.json       modify: types of the plugin's virtual module
tsconfig.node.json      modify: include pwa-assets.config.ts
.browserslistrc         the floor, for the lint tools
stylelint.config.js     CSS features newer than the floor
pwa-assets.config.ts    how the PNG icons are made from the SVG
public/
  favicon.svg           the one drawing every icon comes from
  favicon.ico, pwa-192x192.png, pwa-512x512.png, maskable-icon-512x512.png, apple-touch-icon-180x180.png
                        generated once and committed
src/
  main.tsx              modify: start only when the gate passed; hand src/pwa to the controller and to Home
  globals.d.ts          modify: the two flags the gate and main.tsx share
  ui/*.css              modify (plan 3's files): a comment on each feature that has a written fallback
  pwa/
    updates.ts          "stored for offline use", looking for a new version, switching at a safe point,
                        and the note that tells the next page where the switch was made
    register.ts         the only file that imports the plugin; builds `updates` for the real browser
    installNote.ts      which home-screen note fits a device; the notes' words; reading the user agent
    env.ts              reads the device once and keeps the note current
    persist.ts          the request for persistent storage
    HomeNotes.tsx       what Home shows: the offline line and the note
    home-notes.css
scripts/
  check-inline-es5.ts   proves the scripts written inside index.html are ES5
e2e/
  pwa-kit.ts            helpers shared by this plan's browser tests
  static-server.ts      a static server that behaves like GitHub Pages, for the update tests
  manifest.spec.ts  install.spec.ts  too-old.spec.ts  offline.spec.ts  home-note.spec.ts  updates.spec.ts
  fallbacks.spec.ts
old-browsers/
  package.json, package-lock.json   Playwright 1.19.2 and nothing else
  smoke.mjs             loads the built app in Chromium 100 and WebKit 15.4 and plays a card
evaluation/
  old-browsers.md       the record of each old-browser run
```

---

### Task 1: The manifest and the icons

**Files:**
- Create: `public/favicon.svg`, `pwa-assets.config.ts`, `e2e/manifest.spec.ts`, `e2e/install.spec.ts`
- Create by running a tool once: `public/favicon.ico`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/maskable-icon-512x512.png`, `public/apple-touch-icon-180x180.png`
- Modify: `package.json`, `package-lock.json`, `vite.config.ts`, `index.html`, `tsconfig.node.json`, `playwright.config.ts`

**Interfaces:**
- Consumes: plan 3's `vite.config.ts` (its `define` of `__APP_VERSION__` and its `worker` setting stay as they are), plan 3's `playwright.config.ts` with its projects `folder` and `root`, Home's "New game" button, and the page's background colour `#0b5d3b`, which plan 3 Task 8 sets on the body in `src/ui/shell.css` and names under its Produces.
- Produces:
  - Every `npm run build` now writes `dist/manifest.webmanifest`, `dist/sw.js` and `dist/workbox-<hash>.js`. Nothing registers the service worker until Task 7.
  - In `playwright.config.ts`: `const OWN_PROJECT: RegExp[]`, the spec files that have a project of their own. Task 8 and plan 5 add entries. The project `install` (full Chromium).
  - The colour `#0b5d3b` is the manifest's theme and background colour. It is plan 3's table green; a test holds the two together.

- [ ] **Step 1: Install the two packages**

Run: `npm install --save-dev --save-exact vite-plugin-pwa@2.0.0 @vite-pwa/assets-generator@2.0.0`
Expected: both appear in `devDependencies` with exact versions. npm reports a few moderate findings in the plugin's build-time tooling. Do not run `npm audit fix --force`: it would change versions this plan pins.

- [ ] **Step 2: Draw the icon**

`public/favicon.svg` is an original mark: a spade on a cream card on the table green. Every other icon is made from this one file.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#0b5d3b" />
  <rect x="136" y="76" width="240" height="360" rx="28" fill="#fdf6e3" />
  <path
    fill="#111827"
    d="M256 140c44 62 88 92 88 142a48 48 0 0 1-74 40c4 26 12 42 28 58h-84c16-16 24-32 28-58a48 48 0 0 1-74-40c0-50 44-80 88-142z"
  />
</svg>
```

- [ ] **Step 3: Make the PNG icons once**

```ts
// pwa-assets.config.ts
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const GREEN = '#0b5d3b';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // 192 and 512 for the manifest, and a 48-pixel favicon.ico. The preset's 64-pixel file is not used.
    transparent: { sizes: [192, 512], favicons: [[48, 'favicon.ico']] },
    // These two are shown without transparency, so the space around the mark is the table green, not white.
    // A launcher may cut a maskable icon down to a circle 80% as wide: at 0.1 the whole card stays inside it.
    maskable: { sizes: [512], padding: 0.1, resizeOptions: { background: GREEN } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: GREEN } },
  },
  images: ['public/favicon.svg'],
});
```

Add `"pwa-assets.config.ts"` to the `include` list of `tsconfig.node.json`.

Run: `npx pwa-assets-generator`
Expected: it ends with `PWA assets generated`, and `public/` holds the five generated files named under Files. Open the three PNGs and look: the spade and card are whole, and the maskable and Apple icons have green, not white, to their edges. The PNGs are committed, so the build needs no image tools. Run the command again only if the drawing changes.

- [ ] **Step 4: Write the failing tests**

```ts
// e2e/manifest.spec.ts
import { type APIRequestContext, expect, test } from '@playwright/test';

const GREEN = '#0b5d3b';

/** Width and height of a PNG, read from its header. */
async function pngSize(request: APIRequestContext, url: string): Promise<string> {
  const response = await request.get(url);
  expect(response.status(), url).toBe(200);
  const bytes = await response.body();
  expect(bytes.subarray(1, 4).toString('latin1'), url).toBe('PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test('the manifest has the name, relative addresses, standalone display and the icons of 9.1 (11.1 item 6)', async ({ page, request, baseURL }) => {
  await page.goto('./');
  const address = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href);
  expect(address).toBe(`${baseURL}manifest.webmanifest`);

  const manifest = (await (await request.get(address!)).json()) as Record<string, unknown> & {
    icons: { src: string; sizes: string; type: string; purpose?: string }[];
  };
  expect(manifest).toMatchObject({
    name: 'Pepper', short_name: 'Pepper', start_url: './', scope: './', display: 'standalone', theme_color: GREEN, background_color: GREEN,
  });
  // No id: a relative id would be read against the whole site, which this app shares with others.
  expect(manifest.id).toBeUndefined();
  // Relative addresses follow the folder the app is served from, with its closing slash.
  expect(new URL('./', address).href).toBe(baseURL);

  expect(manifest.icons).toEqual([
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ]);
  for (const icon of manifest.icons) expect(await pngSize(request, new URL(icon.src, address).href)).toBe(icon.sizes);
});

test('the page names an Apple touch icon, and the launch colour is the colour of the table (9.1)', async ({ page, request }) => {
  await page.goto('./');
  const icon = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href);
  expect(await pngSize(request, icon!)).toBe('180x180');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', GREEN);
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(GREEN.slice(at, at + 2), 16));
  await expect(page.locator('body')).toHaveCSS('background-color', `rgb(${r}, ${g}, ${b})`);
});
```

Chromium's own check is read over the Chrome DevTools Protocol (CDP, the channel a debugger uses). It tells the truth only in the full browser started from a profile kept on disk, so it gets a project of its own. The first test is the control: it shows the check can fail.

```ts
// e2e/install.spec.ts
// Runs only in the "install" project: full Chromium, from a profile kept on disk.
// The default headless browser always reports no problems, and an ordinary test context always reports one.
import { type BrowserContext, chromium, expect, type Page, test as base } from '@playwright/test';

const test = base.extend<{ context: BrowserContext; blockWorkers: boolean }>({
  blockWorkers: [false, { option: true }],
  // The second argument is usually called "use". It is "run" here because a lint rule for React takes "use" for a hook.
  context: async ({ baseURL, headless, blockWorkers }, run) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium', headless, baseURL, serviceWorkers: blockWorkers ? 'block' : 'allow',
    });
    await run(context);
    await context.close();
  },
});

/** What Chromium itself says stands in the way of saving this page to the home screen. */
async function installProblems(page: Page): Promise<string[]> {
  const session = await page.context().newCDPSession(page);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  await session.detach();
  return installabilityErrors.map((problem) => problem.errorId);
}

test.describe('the control', () => {
  // A service worker would answer for the manifest from its own copy, past the change made below.
  test.use({ blockWorkers: true });

  test('a manifest with its icons removed is reported, so the check below means something (11.1 item 6)', async ({ page, context }) => {
    await context.route('**/manifest.webmanifest', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), icons: [] } });
    });
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    expect(await installProblems(page)).toEqual(['manifest-missing-suitable-icon', 'no-acceptable-icon']);
  });
});

test('Chromium finds nothing that would stop the app being saved to the home screen (11.1 item 6)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  expect(await installProblems(page)).toEqual([]);
});
```

In `playwright.config.ts`, add the list above `defineConfig` and change `projects` to this. Keep whatever `testMatch` plan 3 gave `root` and add the manifest test to it.

```ts
/** Spec files that have a project of their own, and so are kept out of `folder` and `root`. */
const OWN_PROJECT = [/install\.spec\.ts/];
```

```ts
  projects: [
    { name: 'folder', testIgnore: OWN_PROJECT },
    // Only what spec 11.1 asks to see from a root as well: the whole game, the manifest and (Task 7) offline play.
    { name: 'root', testMatch: [/game\.spec\.ts/, /manifest\.spec\.ts/], testIgnore: OWN_PROJECT, use: { baseURL: ROOT } },
    // Chromium's own check of the manifest needs the full browser, not the headless shell. Each test starts and
    // stops a whole browser, which can take half a minute on a busy machine: hence the longer limit.
    { name: 'install', testMatch: /install\.spec\.ts/, timeout: 120_000, use: { channel: 'chromium' } },
  ],
```

- [ ] **Step 5: Run the tests to see them fail**

Run: `npm run build`, then `npx playwright test manifest install`
Expected: FAIL, 6 failed (two manifest tests in each of `folder` and `root`, two in `install`), because the page names no manifest and no Apple touch icon.

- [ ] **Step 6: Add the plugin and the links**

Three additions to `vite.config.ts`; everything else in it is plan 3's and stays. Import the plugin: `import { VitePWA } from 'vite-plugin-pwa';`. Above `defineConfig`, add the constant. In `plugins`, after `react()`, add the `VitePWA` entry.

```ts
// The green of the table: the page background in src/ui/shell.css, the icons, and the launch screen.
const GREEN = '#0b5d3b';
```

```ts
    VitePWA({
      strategies: 'generateSW',
      // A new version downloads and then waits. src/pwa/updates.ts decides when to switch.
      registerType: 'prompt',
      // Nothing is added to index.html. Only src/pwa/register.ts registers the worker, and only when the gate passed.
      injectRegister: false,
      // The icons are listed once, by workbox.globPatterns below.
      includeManifestIcons: false,
      manifest: {
        name: 'Pepper',
        short_name: 'Pepper',
        description: 'Pepper, the bid-euchre card game, against three computer players.',
        // Relative to the manifest, so they follow the folder the app is served from. No "id" on purpose.
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: GREEN,
        background_color: GREEN,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'pepper',
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        navigateFallback: 'index.html',
      },
    }),
```

In the `<head>` of `index.html`, above `<title>`, add these four lines. They are written with a leading slash, as Vite expects in this file; the build rewrites them to relative addresses, and the manifest test reads the built page.

```html
    <meta name="theme-color" content="#0b5d3b" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="icon" href="/favicon.svg" sizes="any" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
```

- [ ] **Step 7: Run the tests to see them pass**

Run: `npm run build`, then `npx playwright test manifest install`
Expected: the build now ends with the plugin's report (`PWA v2.0.0`, `mode generateSW`, `precache`, and the files `dist/sw.js` and `dist/workbox-<hash>.js`). PASS, 6 tests.

- [ ] **Step 8: Commit**

```bash
npm run format
npm run check
git add package.json package-lock.json vite.config.ts index.html tsconfig.node.json playwright.config.ts pwa-assets.config.ts public e2e/manifest.spec.ts e2e/install.spec.ts
git commit -m "Add the web app manifest, the icons and the service worker build"
```

---

### Task 2: The "too old" line

**Files:**
- Create: `e2e/too-old.spec.ts`
- Modify: `index.html`, `src/main.tsx`, `src/globals.d.ts`

**Interfaces:**
- Consumes: plan 3's `src/main.tsx`, which builds the controller with `createController(browserDeps())`, imports the two stylesheets, and renders `<App controller={controller} homeNotes={null} />`; and `AxeBuilder` from `@axe-core/playwright`, which plan 3 installed for its scan of every screen.
- Produces:
  - In the page: `<p id="too-old">` (hidden until needed) and, inside `<noscript>`, `<p id="no-js">`.
  - `window.__tooOld?: boolean`, set by the gate when the browser lacks one of five features, and by the gate's backstop when the app fails before its first screen is up.
  - `window.__appStarted?: boolean`, set by `src/main.tsx` once the first screen is up. From then on the backstop stays quiet.
  - The rule every later task keeps: `src/main.tsx` starts nothing, and registers no service worker, when `window.__tooOld` is set.

- [ ] **Step 1: Write the failing test**

```ts
// e2e/too-old.spec.ts
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

declare global {
  interface Window {
    __tooOld?: boolean;
    __appStarted?: boolean;
  }
}

const LINE =
  'This browser is too old to play Pepper. Please update it, or open this page in a current version of Chrome, Edge, Firefox or Safari.';

const state = (page: Page) =>
  page.evaluate(async () => ({
    tooOld: window.__tooOld === true,
    started: window.__appStarted === true,
    workers: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  }));

async function expectTheLine(page: Page): Promise<void> {
  await expect(page.locator('#too-old')).toHaveText(LINE);
  await expect(page.locator('#too-old')).toBeInViewport();
  await expect(page.locator('#root')).toBeEmpty();
}

test('a current browser starts the app and never sees the line (3)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#too-old')).toBeHidden();
  expect(await state(page)).toMatchObject({ tooOld: false, started: true });
});

// Each entry takes away one feature the gate looks for, as a browser below the floor would lack it.
const withheld: Record<string, () => void> = {
  'Array.prototype.at': () => { delete (Array.prototype as { at?: unknown }).at; },
  'Object.hasOwn': () => { delete (Object as { hasOwn?: unknown }).hasOwn; },
  'Array.prototype.findLast': () => { delete (Array.prototype as { findLast?: unknown }).findLast; },
  structuredClone: () => { delete (globalThis as { structuredClone?: unknown }).structuredClone; },
  'AbortSignal.prototype.throwIfAborted': () => { delete (AbortSignal.prototype as { throwIfAborted?: unknown }).throwIfAborted; },
};

for (const [feature, withhold] of Object.entries(withheld)) {
  test(`without ${feature}: the "too old" line, an empty page behind it, and no service worker (3, 11.1 item 9)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(withhold);
    await page.goto('./');
    await expectTheLine(page);
    await page.waitForLoadState('networkidle'); // time for a registration to show, if one were made
    expect(await state(page)).toEqual({ tooOld: true, started: false, workers: 0 });
    expect(errors).toEqual([]);
  });
}

// Plan 3's scan of every screen (its e2e/a11y.spec.ts) cannot reach this one. Same scan, same report.
test('no serious accessibility problem: the "too old" line (11.1 item 10)', async ({ page }) => {
  await page.addInitScript(withheld['AbortSignal.prototype.throwIfAborted']!);
  await page.goto('./');
  await expectTheLine(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('a script the browser cannot read gives the line, not a blank page (3)', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'const tooNew = ;' }));
  await page.goto('./');
  await expectTheLine(page);
});

test('a first screen that fails on something the gate does not test gives the line, not a blank page (3)', async ({ page }) => {
  // React attaches the first screen to #root with appendChild. Here that one call fails.
  await page.addInitScript(() => {
    const appendChild = Node.prototype.appendChild;
    Node.prototype.appendChild = function <T extends Node>(this: Node, child: T): T {
      if (this instanceof Element && this.id === 'root') throw new Error('withheld');
      return appendChild.call(this, child) as T;
    };
  });
  await page.goto('./');
  await expectTheLine(page);
  await page.waitForLoadState('networkidle'); // time for a registration to show, if one were made
  expect(await state(page)).toEqual({ tooOld: true, started: false, workers: 0 });
});

test('a stylesheet that fails to load is not mistaken for an old browser', async ({ page }) => {
  await page.route('**/assets/*.css', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#too-old')).toBeHidden();
});

test.describe('with JavaScript switched off', () => {
  test.use({ javaScriptEnabled: false });
  test('one plain line says so', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#no-js')).toBeInViewport();
    await expect(page.locator('#too-old')).toBeHidden();
  });
});

test('the built page still carries the gate ahead of the app, and a line for browsers without modules', async ({ request }) => {
  const html = await (await request.get('./')).text();
  expect(html).toContain("typeof AbortSignal.prototype.throwIfAborted === 'function'");
  expect(html).toMatch(/<script nomodule>[\s\S]*?getElementById\('too-old'\)[\s\S]*?<\/script>/);
  expect(html).not.toContain('registerSW.js');
});
```

The `workers: 0` part of these tests is true by default until Task 7 registers a service worker. From then on it pins that a browser the gate turned away never gets one, and neither does a page whose first screen failed.

- [ ] **Step 2: Run the test to see it fail**

Run: `npm run build`, then `npx playwright test too-old`
Expected: FAIL, 11 failed and 1 passed (the stylesheet test), because the page has no `#too-old` line.

- [ ] **Step 3: Put the gate in `index.html`**

Inside `<head>`, below `<title>`, add a `<style>` element for the two lines `#too-old` and `#no-js`. It sits in the page, not in the app's stylesheet, which an old browser may never load. The tests hold it to two things. `#too-old` has `display: none` until the gate sets `display: block`. And each line, once shown, is inside the viewport: plan 3's body is fixed and cannot scroll, so both lines are fixed to the top of the screen, above the app. Beyond that, plain dark text on white.

The `<body>` becomes this. The first script is a classic script in ES5 (the 2009 edition of JavaScript, which every browser in use can read), so it runs where the app cannot. The module script is plan 3's line, unchanged, and stays last.

```html
  <body>
    <div id="root"></div>
    <p id="too-old">
      This browser is too old to play Pepper. Please update it, or open this page in a current version of Chrome, Edge,
      Firefox or Safari.
    </p>
    <noscript><p id="no-js">Pepper needs JavaScript. Please turn it on and reload this page.</p></noscript>
    <script>
      // The gate for the oldest supported browsers (spec section 3). A classic script in ES5, so that every browser
      // can run it. It runs while the page is being read, before the module script below.
      // Keep in step with .browserslistrc and with build.target in vite.config.ts.
      (function () {
        var ok = false;
        try {
          ok =
            typeof Array.prototype.at === 'function' && // Chrome 92, Safari 15.4, Firefox 90
            typeof Object.hasOwn === 'function' && // Chrome 93, Safari 15.4, Firefox 92
            typeof Array.prototype.findLast === 'function' && // Chrome 97, Safari 15.4, Firefox 104
            typeof structuredClone === 'function' && // Chrome 98, Safari 15.4, Firefox 94
            typeof AbortSignal === 'function' &&
            typeof AbortSignal.prototype.throwIfAborted === 'function'; // Chrome 100, Safari 15.4, Firefox 97
        } catch (e) {
          ok = false;
        }
        function showTooOld() {
          window.__tooOld = true;
          var line = document.getElementById('too-old');
          if (line) line.style.display = 'block';
        }
        if (!ok) showTooOld();
        // The backstop: the app's script could not be read, or failed before its first screen was up.
        // A file that fails to load (a picture, the stylesheet) does not come this way.
        window.addEventListener('error', function () {
          if (!window.__appStarted) showTooOld();
        });
        window.addEventListener('unhandledrejection', function () {
          if (!window.__appStarted) showTooOld();
        });
      })();
    </script>
    <script nomodule>
      // A browser without module scripts never runs the app at all.
      document.getElementById('too-old').style.display = 'block';
    </script>
    <script type="module" src="/src/main.tsx"></script>
  </body>
```

The spec fixes only that the message is one plain line. The words above, and the line shown when JavaScript is off, are this plan's.

- [ ] **Step 4: Start the app only when the gate passed**

Add to `src/globals.d.ts`:

```ts
interface Window {
  /** Set by the gate in index.html when the browser is below the supported floor, or when the app failed to start. */
  __tooOld?: boolean;
  /** Set by main.tsx once the first screen is up. From then on the gate's backstop stays quiet. */
  __appStarted?: boolean;
}
```

`src/main.tsx` becomes this. The imports, `browserDeps()` and the two stylesheets are plan 3's and stay; the two checks of `__tooOld`, `flushSync` and the flag are new.

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { browserDeps } from './app/browser.ts';
import { createController } from './app/controller.ts';
import { App } from './ui/App.tsx';
import './ui/shell.css';
import './ui/table.css';

// The gate in index.html has already run. On a browser below the floor nothing here starts.
if (!window.__tooOld) {
  const controller = createController(browserDeps());
  const root = createRoot(document.getElementById('root')!);
  // Rendered at once, not later, so that a first screen that fails is reported while the gate's backstop still listens.
  flushSync(() => {
    root.render(
      <StrictMode>
        <App controller={controller} homeNotes={null} />
      </StrictMode>,
    );
  });
  // A first screen that failed has set __tooOld through the gate's backstop. Then the app has not started.
  if (!window.__tooOld) window.__appStarted = true;
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npm run build`, then `npx playwright test too-old`
Expected: PASS, 12 tests. If the scan fails, its message names the rule and the element: change the page, never the test.

- [ ] **Step 6: See that the backstop test depends on `flushSync`**

In `src/main.tsx`, replace the `flushSync(() => { ... })` wrapper by its inner `root.render(...)` call alone, and take out the import of `flushSync`: an unused import stops the build. Run: `npm run build`, then `npx playwright test too-old`
Expected: FAIL in "a first screen that fails on something the gate does not test": React now renders after `__appStarted` is set, so the backstop stays quiet and the page is blank. Put both back and build again.

- [ ] **Step 7: Commit**

```bash
npm run format
npm run check
git add index.html src/main.tsx src/globals.d.ts e2e/too-old.spec.ts
git commit -m "Show one plain line on a browser that is too old"
```

---

### Task 3: Updates: finding a new version and switching at a safe point

**Files:**
- Create: `src/pwa/updates.ts`
- Test: `src/pwa/updates.test.ts`

**Interfaces:**
- Consumes: nothing. The browser and the plugin arrive as arguments, so this file runs under `npm test` without either.
- Produces, exported from `src/pwa/updates.ts`:

```ts
/** The two places where a new version may take over (spec 9.3): Home, and the gap before the next hand is dealt. */
export type SafePoint = 'home' | 'deal';
/** Where the page that switches versions leaves its note for the page that loads next. */
export const SWITCHED_KEY = 'pepper:switched';
/** The parts of sessionStorage that are used here. */
export interface SessionStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
export interface UpdatesState {
  /** A service worker is active for this app, so every file it needs is stored on the device. */
  readonly offlineReady: boolean;
  /** A newer version has been downloaded and is waiting for a safe point. */
  readonly updateReady: boolean;
}
/** The parts of a ServiceWorkerRegistration that are used here. */
export interface WorkerRegistration { readonly waiting: unknown; update(): Promise<unknown> }
/** The parts of navigator.serviceWorker that are used here. */
export interface WorkerContainer {
  readonly controller: unknown;
  readonly ready: Promise<unknown>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}
/** The parts of document that are used here. */
export interface PageDocument { readonly visibilityState: string; addEventListener(type: 'visibilitychange', listener: () => void): void }
/** The options of the plugin's registerSW that are used here. */
export interface RegisterOptions {
  onRegisteredSW?: (swUrl: string, registration: WorkerRegistration | undefined) => void;
  onNeedRefresh?: () => void;
  onNeedReload?: () => void;
  onRegisterError?: (error: unknown) => void;
}
export interface UpdatesDeps {
  /** registerSW from 'virtual:pwa-register'. It returns the function that tells a waiting worker to take over. */
  registerSW: (options: RegisterOptions) => () => Promise<void>;
  /** navigator.serviceWorker, or undefined where the browser has none. */
  container: WorkerContainer | undefined;
  doc: PageDocument;
  /** Reloads this page. */
  reload: () => void;
  /** Gives sessionStorage. A function, because where storage is blocked even reading the property can throw. */
  session: () => SessionStore;
}
export interface Updates {
  getState(): UpdatesState;
  subscribe(listener: () => void): () => void;
  /** Registers the service worker and starts watching. Call once, and only when the gate in index.html passed. */
  start(): void;
  /** Asks the browser to look for a new version. Never rejects. */
  checkForUpdate(): Promise<void>;
  /**
   * Call only at a safe point, saying which, and wait for it before letting the player go on.
   * Nothing waiting: resolves at once. A version waiting: activates it, leaves a note of `where` under SWITCHED_KEY,
   * and reloads this page; then it never resolves.
   * If the switch has not happened after `timeoutMs`, resolves, and the game goes on with the old version.
   */
  applyUpdateNow(where: SafePoint, timeoutMs?: number): Promise<void>;
}
export function createUpdates(deps: UpdatesDeps): Updates;
/**
 * Reads the note the last page left, and removes it. Gives null when there is none, when it is not a safe point,
 * and when storage cannot be read. Call once, when the app starts.
 */
export function takeSwitchedAt(session: () => SessionStore): SafePoint | null;
```

The note is what lets plan 3's controller ask the player nothing after a switch (spec 9.3). The page that loads next reads it with `takeSwitchedAt` and hands it to the controller as `switchedAt` (Task 7). After a switch at Home the app then opens on Home, and after a switch between hands it deals the next hand at once. Without the note it would open on the saved game with "Tap to carry on", as on any other visit.

- [ ] **Step 1: Write the failing test**

```ts
// src/pwa/updates.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdates, type RegisterOptions, SWITCHED_KEY, takeSwitchedAt } from './updates.ts';

function harness(given: { controlled?: boolean; noWorkers?: boolean; storageBlocked?: boolean } = {}) {
  const onControllerChange: (() => void)[] = [];
  const onVisibility: (() => void)[] = [];
  let ready = (): void => {};
  const container = {
    controller: given.controlled ? ({} as unknown) : null,
    ready: new Promise<void>((resolve) => { ready = resolve; }),
    addEventListener: (_type: 'controllerchange', listener: () => void) => void onControllerChange.push(listener),
  };
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_type: 'visibilitychange', listener: () => void) => void onVisibility.push(listener),
  };
  let options: RegisterOptions = {};
  const activateWaiting = vi.fn(async () => {});
  const registerSW = vi.fn((given: RegisterOptions) => { options = given; return activateWaiting; });
  /** What the page did on its way out, in order: the note for the page that loads next, and the reload. */
  const log: string[] = [];
  const reload = vi.fn(() => void log.push('reload'));
  const session = {
    getItem: () => null,
    setItem: (key: string, value: string) => {
      if (given.storageBlocked) throw new Error('blocked');
      log.push(`${key}=${value}`);
    },
    removeItem: () => {},
  };
  const registration = { waiting: null as unknown, update: vi.fn(async () => {}) };
  const updates = createUpdates({ registerSW, container: given.noWorkers ? undefined : container, doc, reload, session: () => session });
  return {
    updates, registerSW, activateWaiting, reload, registration, log,
    options: () => options,
    /** The plugin reports that the worker is registered. */
    registered: () => options.onRegisteredSW?.('./sw.js', registration),
    /** A new version finished downloading and waits. */
    downloaded: () => { registration.waiting = {}; options.onNeedRefresh?.(); },
    /** A worker takes control of this page. */
    takesControl: () => { container.controller = {}; for (const listener of onControllerChange) listener(); },
    becomes: (visibility: 'visible' | 'hidden') => { doc.visibilityState = visibility; for (const listener of onVisibility) listener(); },
    ready: async () => { ready(); await Promise.resolve(); await Promise.resolve(); },
  };
}

/** True when the promise has settled by the time already-queued work has run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => { done = true; });
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('offline (9.2)', () => {
  it('says ready only once a service worker is active, which means every file is stored (9.2)', async () => {
    const h = harness();
    h.updates.start();
    h.registered();
    expect(h.updates.getState().offlineReady).toBe(false);
    await h.ready();
    expect(h.updates.getState().offlineReady).toBe(true);
  });

  it('tells its subscribers once when the state changes, and not when it does not', async () => {
    const h = harness();
    const listener = vi.fn();
    const unsubscribe = h.updates.subscribe(listener);
    h.updates.start();
    await h.ready();
    expect(listener).toHaveBeenCalledTimes(1);
    h.downloaded();
    h.downloaded(); // the plugin can report one update twice
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    h.takesControl();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('a browser with no service workers still starts: never ready, nothing to apply', async () => {
    const h = harness({ noWorkers: true });
    h.updates.start();
    expect(h.updates.getState()).toEqual({ offlineReady: false, updateReady: false });
    expect(await settled(h.updates.applyUpdateNow('home'))).toBe(true);
    expect(h.reload).not.toHaveBeenCalled();
  });
});

describe('looking for a new version (9.3)', () => {
  it('looks when the app starts and each time it returns to the foreground, not when it is hidden (9.3)', () => {
    const h = harness({ controlled: true });
    h.updates.start();
    expect(h.registration.update).toHaveBeenCalledTimes(0);
    h.registered();
    expect(h.registration.update).toHaveBeenCalledTimes(1);
    h.becomes('hidden');
    expect(h.registration.update).toHaveBeenCalledTimes(1);
    h.becomes('visible');
    expect(h.registration.update).toHaveBeenCalledTimes(2);
  });

  it('a check with no connection fails quietly', async () => {
    const h = harness({ controlled: true });
    h.registration.update.mockRejectedValue(new TypeError('Failed to fetch'));
    h.updates.start();
    h.registered();
    await expect(h.updates.checkForUpdate()).resolves.toBeUndefined();
  });

  it('never lets the plugin reload the page itself: it passes its own onNeedReload', () => {
    const h = harness();
    h.updates.start();
    expect(h.registerSW).toHaveBeenCalledTimes(1);
    expect(typeof h.options().onNeedReload).toBe('function');
  });

  it('a version that was already waiting when the app started is reported', () => {
    const h = harness({ controlled: true });
    h.registration.waiting = {};
    h.updates.start();
    h.registered();
    expect(h.updates.getState().updateReady).toBe(true);
  });
});

describe('switching versions (9.3)', () => {
  it('with nothing waiting, the safe point passes at once and nothing reloads (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    expect(await settled(h.updates.applyUpdateNow('deal'))).toBe(true);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(h.log).toEqual([]);
  });

  it('before it has started, a safe point passes at once: the app opens on Home before anything is registered', async () => {
    const h = harness({ controlled: true });
    expect(await settled(h.updates.applyUpdateNow('home'))).toBe(true);
    expect(h.log).toEqual([]);
  });

  it('a downloaded version does nothing until a safe point, then is activated and this page reloads once (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    expect(h.updates.getState().updateReady).toBe(true);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(h.reload).not.toHaveBeenCalled();

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.activateWaiting).toHaveBeenCalledTimes(1);
    expect(h.reload).not.toHaveBeenCalled(); // not before the new worker has control
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(await settled(waiting)).toBe(false); // the game does not go on in the old page
  });

  it('works on a page open since its first visit, which the plugin alone would not reload', async () => {
    const h = harness({ controlled: false });
    h.updates.start();
    h.registered();
    h.takesControl(); // the first worker claims the page: not an update
    expect(h.reload).not.toHaveBeenCalled();
    expect(h.updates.getState().updateReady).toBe(false);
    h.downloaded();
    void h.updates.applyUpdateNow('deal');
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
  });

  it('asking twice during the switch activates once and gives the same promise', () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const first = h.updates.applyUpdateNow('deal');
    const second = h.updates.applyUpdateNow('deal');
    expect(second).toBe(first);
    expect(h.activateWaiting).toHaveBeenCalledTimes(1);
  });

  it('if the new worker never takes over, the game goes on with the old version after the wait', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const waiting = h.updates.applyUpdateNow('deal', 4000);
    await vi.advanceTimersByTimeAsync(3999);
    expect(await settled(waiting)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await settled(waiting)).toBe(true);
    expect(h.log).toEqual([]);
  });

  it('a switch that comes after that wait does not reload the page in the hand that has begun (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const waiting = h.updates.applyUpdateNow('deal', 4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await settled(waiting)).toBe(true); // the next hand is dealt on the old version
    h.registration.waiting = null;
    h.takesControl(); // the new worker takes over late
    expect(h.log).toEqual([]);
    void h.updates.applyUpdateNow('home'); // the next safe point
    expect(h.log).toEqual([`${SWITCHED_KEY}=home`, 'reload']);
  });

  it('two tabs: a switch made by another tab does not reload this one until its own safe point', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    h.registration.waiting = null; // the other tab activated it
    h.takesControl();
    expect(h.reload).not.toHaveBeenCalled();
    expect(h.updates.getState().updateReady).toBe(true);

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(await settled(waiting)).toBe(false);
  });

  it('two tabs, on a page open since its first visit: the first claim counts as having a controller', async () => {
    const h = harness({ controlled: false });
    h.updates.start();
    h.registered();
    h.takesControl(); // the first worker claims the page
    h.downloaded();
    h.registration.waiting = null; // the other tab activated it
    h.takesControl();
    expect(h.reload).not.toHaveBeenCalled();

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(await settled(waiting)).toBe(false);
  });
});

describe('the note for the page that loads next (9.3)', () => {
  /** A sessionStorage that holds what it is given. */
  function store(entries: [string, string][] = []) {
    const kept = new Map(entries);
    return {
      kept,
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    };
  }

  it('says where the switch was made, and is written just before the reload (9.3)', () => {
    for (const where of ['home', 'deal'] as const) {
      const h = harness({ controlled: true });
      h.updates.start();
      h.registered();
      h.downloaded();
      void h.updates.applyUpdateNow(where);
      expect(h.log).toEqual([]);
      h.takesControl();
      expect(h.log).toEqual([`${SWITCHED_KEY}=${where}`, 'reload']);
    }
    expect(SWITCHED_KEY).toBe('pepper:switched');
  });

  it('a device that blocks storage still switches', () => {
    const h = harness({ controlled: true, storageBlocked: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    void h.updates.applyUpdateNow('deal');
    h.takesControl();
    expect(h.log).toEqual(['reload']);
  });

  it('is read once by the next page, and then it is gone', () => {
    const session = store([[SWITCHED_KEY, 'deal']]);
    expect(takeSwitchedAt(() => session)).toBe('deal');
    expect(session.kept.size).toBe(0);
    expect(takeSwitchedAt(() => session)).toBeNull();
    session.setItem(SWITCHED_KEY, 'home');
    expect(takeSwitchedAt(() => session)).toBe('home');
  });

  it('anything else under that key, or storage that cannot be read, is no note at all', () => {
    const session = store([[SWITCHED_KEY, 'table']]);
    expect(takeSwitchedAt(() => session)).toBeNull();
    expect(session.kept.size).toBe(0);
    expect(takeSwitchedAt(() => { throw new Error('blocked'); })).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/pwa/updates.test.ts`
Expected: FAIL, because `./updates.ts` does not exist.

- [ ] **Step 3: Implement `src/pwa/updates.ts`** with the exports listed under Interfaces.

Why it is written by hand: the plugin's stock recipe has two faults, both reproduced in a real browser. It does not reload a page that has been open since its first visit, and it reloads every open page at once, so a second tab would be interrupted in the middle of its hand. So the plugin is told never to reload, and this file reloads from its own listener, in the page that asked and nowhere else.

- The state starts as `{ offlineReady: false, updateReady: false }`. `getState` gives the same object until something changes, and a listener is called once for each real change. React's `useSyncExternalStore` needs both.
- `start()` calls `deps.registerSW` once and keeps the function it returns, which activates a waiting worker. It passes four options. `onRegisteredSW` keeps the registration, sets `updateReady` if the registration already has a `waiting` worker, and calls `checkForUpdate()`. `onNeedRefresh` sets `updateReady`. `onNeedReload` is an empty function: giving it is what stops the plugin reloading the page. `onRegisterError` is an empty function: with no worker the app still plays while a connection lasts.
- When `deps.container` is undefined, `start()` does nothing more. Otherwise it notes whether the page already has a controller, and listens:
  - `controllerchange`, when this page asked for the switch: write the note and reload, once only.
  - `controllerchange`, when it did not ask and already had a controller: another tab made the switch. Remember that, set `updateReady`, and do not reload. This page still runs the old code.
  - `controllerchange` on a page that had no controller: the first worker claiming a first visit. Not an update. From that claim on, the page counts as having a controller, so a later change it did not ask for is another tab's switch.
  - `container.ready` resolves when a worker is active, which is after its install step has stored every file: set `offlineReady`. This is used, not the plugin's `onOfflineReady`, which fires on the first install only.
  - `visibilitychange` with `doc.visibilityState === 'visible'`: `checkForUpdate()`.
- `checkForUpdate()` awaits `registration.update()` and swallows any failure.
- `applyUpdateNow(where, timeoutMs = 4000)`, in this order: a switch already asked for gives back the same promise. If another tab made the switch, write the note, reload once and return a promise that never resolves. With no registration or nothing `waiting`, resolve at once; that is also the case before `start()` has been called. Otherwise remember that this page asked, and where; call the activating function; and return a promise that resolves only after `timeoutMs`, forgetting that this page asked. Normally the reload comes first: a switch takes about a second. The 4 seconds are this plan's choice. They are also the longest that "Next hand", or a tap on Home, can be kept waiting, and only when a switch was asked for and did not come.
- A new worker that takes control after those 4 seconds finds a page that no longer asks. It is treated as another tab's switch: no reload now, and the switch at this page's next safe point. By then the next hand may have begun, and a hand is never interrupted (spec 9.3).
- The note is written in one place, just before `deps.reload()`: `deps.session().setItem(SWITCHED_KEY, where)`, inside `try`. Where storage is blocked the page reloads all the same, and the next page opens as on any other visit.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/pwa/updates.test.ts`
Expected: PASS, 20 tests.

- [ ] **Step 5: Commit**

```bash
npm run format
npm run check
git add src/pwa/updates.ts src/pwa/updates.test.ts
git commit -m "Add update checks and the switch to a new version at a safe point"
```

---

### Task 4: Which home-screen note fits the device

**Files:**
- Create: `src/pwa/installNote.ts`, `src/pwa/env.ts`
- Test: `src/pwa/installNote.test.ts`, `src/pwa/env.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces, exported from `src/pwa/installNote.ts`:
  - `type InstallNote = 'none' | 'ios-safari' | 'ios-other' | 'mac-safari' | 'prompt' | 'android-menu'`
  - `interface InstallEnv`, seven booleans, each a fact about what the device can do:
    - `installed`: the app is already running from the home screen or the Dock.
    - `canPrompt`: the browser has offered its own prompt, and it has not been used yet.
    - `appleEngine`: `navigator.standalone` exists. Only Apple's engine has it: every browser on iPhone and iPad, and Safari 17 or later on a Mac.
    - `touch`: more than one touch point. An iPad calls itself a Mac, but a Mac has no touch screen.
    - `safari`: the user agent (the text a browser sends to name itself) is Safari's own, not another browser's and not a page opened inside another app.
    - `android`: the user agent names Android.
    - `waited`: the browser has had time to offer its prompt.
  - `installNote(env: InstallEnv): InstallNote`, the first of these that fits: `installed` gives `'none'`; `canPrompt` gives `'prompt'`; `appleEngine && touch` gives `'ios-safari'` when `safari`, else `'ios-other'`; `appleEngine && safari` gives `'mac-safari'`; `android && waited` gives `'android-menu'`; anything else `'none'`.
  - `NOTE_TEXT: Record<'ios-safari' | 'ios-other' | 'mac-safari' | 'android-menu', string>`, the words of spec 9.1 exactly as the test below has them, and `PROMPT_LABEL = 'Add to home screen'`.
  - `isSafari(userAgent: string): boolean`: true when the text has both `Version/<digit>` and `Safari/<digit>` and none of `Chrome/`, `Chromium/`, `CriOS/`, `FxiOS/`, `EdgiOS/`, `Edg/`, `OPR/`, `OPiOS/`, `OPT/`, `DuckDuckGo/`, `GSA/`, `Android`. No capability separates Safari from the other browsers on an iPhone, which all run Apple's engine, so here the name is read.
  - `isAndroid(userAgent: string): boolean`: the text has `Android`. The reason is below.
  - `isFirefox(userAgent: string): boolean`: the text has `Firefox/<digit>`. Firefox on iPhone and iPad says `FxiOS` and is Apple's engine, so it is not Firefox here. Task 5 uses this.
- Produces, exported from `src/pwa/env.ts`:
  - `const PROMPT_WAIT_MS = 3000`: how long a browser is given to offer its own prompt before Android gets the written instruction. This plan's choice.
  - `interface InstallWindow`, the parts of `window` that are used: `navigator: { userAgent: string; maxTouchPoints: number; standalone?: boolean }`, `matchMedia(query: string): { matches: boolean }`, `addEventListener(type: string, listener: (event: Event) => void): void`, `setTimeout(handler: () => void, ms: number): unknown`.
  - `readEnv(win: InstallWindow): InstallEnv`: `installed` is `matchMedia('(display-mode: standalone)').matches || navigator.standalone === true`; `appleEngine` is `navigator.standalone !== undefined`; `touch` is `navigator.maxTouchPoints > 1`; `safari` and `android` from the user agent; `canPrompt` and `waited` start false.
  - `interface InstallStore { getNote(): InstallNote; subscribe(listener: () => void): () => void; prompt(): void }`
  - `watchInstall(win: InstallWindow): InstallStore`: reads the device once, then keeps the note current. On `beforeinstallprompt` (the event Chromium sends when the app can be installed; it is not in TypeScript's DOM library, so declare `interface InstallPromptEvent extends Event { prompt(): Promise<unknown> }` in this file) it calls `preventDefault()`, which keeps the browser's own banner away, keeps the event, and sets `canPrompt`. On `appinstalled` it sets `installed` and drops the event. After `PROMPT_WAIT_MS` it sets `waited`. `prompt()` opens the kept event's prompt once, sets `canPrompt` false, and ignores a rejection. Listeners are called only when the note changes.

Spec 9.1 gives the Mac note to "Safari on a Mac". Add to Dock exists from Safari 17, and that is also where `navigator.standalone` appears on a Mac, so an older Safari on a Mac gets no note. This is this plan's reading; "How to play" (plan 3) still states the limit for those Macs.

Spec 9.1 says the note is chosen by what the device can do, not by its name. Which kind of device it is, iPhone, iPad or Mac, is read from capabilities alone. The name is read for two things within that, and both are this plan's decision. One is Safari, as said above. The other is Android: the written instruction there is right only on Android, and no capability separates an Android browser that will never offer a prompt from a browser on a computer that will never offer one. A wrong reading of either changes one short note and nothing else.

- [ ] **Step 1: Write the failing tests**

```ts
// src/pwa/installNote.test.ts
import { describe, expect, it } from 'vitest';
import { type InstallEnv, installNote, isAndroid, isFirefox, isSafari, NOTE_TEXT, PROMPT_LABEL } from './installNote.ts';

const NOTHING: InstallEnv = { installed: false, canPrompt: false, appleEngine: false, touch: false, safari: false, android: false, waited: false };
const KEYS = Object.keys(NOTHING) as (keyof InstallEnv)[];
/** Every combination of the seven facts: 128 devices. */
const ALL: InstallEnv[] = Array.from({ length: 2 ** KEYS.length }, (_, bits) => {
  const env = { ...NOTHING };
  KEYS.forEach((key, index) => { env[key] = ((bits >> index) & 1) === 1; });
  return env;
});

// User agents copied from the device list of Playwright 1.65.2: iPhone 15, Desktop Safari, Pixel 7, Desktop Chrome, Desktop Edge, Desktop Firefox.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Mobile Safari/537.36';
const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';
const DESKTOP_EDGE = `${DESKTOP_CHROME} Edg/159.0.8154.6`;
const DESKTOP_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0';

describe('installNote (9.1)', () => {
  it.each<[string, Partial<InstallEnv>, string]>([
    ['Safari on an iPhone, or on an iPad that calls itself a Mac', { appleEngine: true, touch: true, safari: true }, 'ios-safari'],
    ['another browser on an iPhone or iPad', { appleEngine: true, touch: true }, 'ios-other'],
    ['Safari 17 or later on a Mac', { appleEngine: true, safari: true }, 'mac-safari'],
    ['Safari on a Mac too old for Add to Dock', { safari: true }, 'none'],
    ['a browser that has offered its own prompt', { canPrompt: true }, 'prompt'],
    ['Android Chrome with its prompt', { canPrompt: true, android: true, waited: true }, 'prompt'],
    ['Android with no prompt, once it has had time to offer one', { android: true, waited: true }, 'android-menu'],
    ['Android in its first seconds', { android: true }, 'none'],
    ['Firefox on a computer', { waited: true }, 'none'],
    ['the home-screen app on an iPhone', { installed: true, appleEngine: true, touch: true, safari: true }, 'none'],
    ['the installed app on Android', { installed: true, android: true, waited: true, canPrompt: true }, 'none'],
  ])('%s', (_device, facts, expected) => {
    expect(installNote({ ...NOTHING, ...facts })).toBe(expected);
  });

  it('nothing is ever shown when the app already runs from the home screen (9.1)', () => {
    for (const env of ALL) if (env.installed) expect(installNote(env)).toBe('none');
  });

  it("a browser's own prompt wins over every written instruction", () => {
    for (const env of ALL) if (!env.installed && env.canPrompt) expect(installNote(env)).toBe('prompt');
  });

  it("the device is judged by what it can do: the iPhone and iPad notes need a touch screen and Apple's engine (9.1)", () => {
    for (const env of ALL) {
      const note = installNote(env);
      if (note === 'ios-safari' || note === 'ios-other') expect(env.appleEngine && env.touch).toBe(true);
      if (note === 'mac-safari') expect(env.appleEngine && !env.touch && env.safari).toBe(true);
      if (note === 'android-menu') expect(env.android && env.waited).toBe(true);
    }
  });
});

describe('the words (9.1)', () => {
  it("are the spec's, word for word", () => {
    expect(NOTE_TEXT['ios-safari']).toBe(
      'Tap Share, then Add to Home Screen (you may need to scroll, or tap View More). If you cannot see Share, first tap the menu button beside the address bar. If there is an Open as Web App switch, make sure it is on. Then open Pepper from its icon once while you are still online. Do this before you start a game: a game begun in Safari stays in Safari, and Safari can delete it after a week.',
    );
    expect(NOTE_TEXT['ios-other']).toBe('Tap Share, then Add to Home Screen. If it is not offered, open this page in Safari.');
    expect(NOTE_TEXT['mac-safari']).toBe('To keep your game, choose File, then Add to Dock. Safari can delete a game left in a tab for a week.');
    expect(NOTE_TEXT['android-menu']).toBe('Open the browser menu and choose Install app or Add to Home screen.');
    expect(PROMPT_LABEL).toBe('Add to home screen');
  });
});

describe('reading the user agent', () => {
  it('knows Safari from the browsers that only mention it', () => {
    expect(isSafari(IPHONE)).toBe(true);
    expect(isSafari(MAC_SAFARI)).toBe(true);
    for (const other of [ANDROID_CHROME, DESKTOP_CHROME, DESKTOP_EDGE, DESKTOP_FIREFOX]) expect(isSafari(other)).toBe(false);
  });

  it('another browser on an iPhone puts its own name where Safari puts Version, or adds its name', () => {
    for (const token of ['CriOS/1', 'FxiOS/1']) expect(isSafari(IPHONE.replace('Version/27.2', token))).toBe(false);
    for (const token of ['EdgiOS/1', 'OPT/1', 'DuckDuckGo/1', 'GSA/1']) expect(isSafari(IPHONE.replace('Mobile/', `${token} Mobile/`))).toBe(false);
  });

  it('a page inside another app has neither Version nor Safari', () => {
    expect(isSafari(IPHONE.replace('Version/27.2 ', '').replace(' Safari/604.1', ''))).toBe(false);
  });

  it('knows Android and Firefox', () => {
    expect(isAndroid(ANDROID_CHROME)).toBe(true);
    expect(isAndroid(IPHONE)).toBe(false);
    expect(isFirefox(DESKTOP_FIREFOX)).toBe(true);
    expect(isFirefox(DESKTOP_CHROME)).toBe(false);
    expect(isFirefox(IPHONE.replace('Version/27.2', 'FxiOS/1'))).toBe(false);
  });
});
```

```ts
// src/pwa/env.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMPT_WAIT_MS, readEnv, watchInstall } from './env.ts';

// The same user agents as in installNote.test.ts.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Mobile Safari/537.36';
const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';

function fakeWindow(given: { userAgent: string; touchPoints?: number; standalone?: boolean; displayStandalone?: boolean }) {
  const handlers = new Map<string, (event: Event) => void>();
  return {
    navigator: { userAgent: given.userAgent, maxTouchPoints: given.touchPoints ?? 0, standalone: given.standalone },
    matchMedia: (query: string) => ({ matches: query === '(display-mode: standalone)' && given.displayStandalone === true }),
    addEventListener: (type: string, listener: (event: Event) => void) => void handlers.set(type, listener),
    setTimeout: (handler: () => void, ms: number) => setTimeout(handler, ms),
    /** Sends an event the way the browser would. */
    send(type: string, event: object = {}) { handlers.get(type)?.(event as Event); },
  };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('readEnv', () => {
  it('an iPad that calls itself a Mac is known by its touch screen (9.1)', () => {
    const env = readEnv(fakeWindow({ userAgent: MAC_SAFARI, touchPoints: 5, standalone: false }));
    expect(env).toMatchObject({ appleEngine: true, touch: true, safari: true, installed: false });
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI, touchPoints: 5, standalone: false })).getNote()).toBe('ios-safari');
  });

  it('a Mac with Safari 17 or later has navigator.standalone and no touch screen', () => {
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI, standalone: false })).getNote()).toBe('mac-safari');
  });

  it('a Mac with an older Safari has no navigator.standalone and no Add to Dock, so no note', () => {
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI })).getNote()).toBe('none');
  });

  it('an iPhone in Safari gets the Safari note, and nothing once it runs from the home screen (9.1)', () => {
    expect(watchInstall(fakeWindow({ userAgent: IPHONE, touchPoints: 5, standalone: false })).getNote()).toBe('ios-safari');
    expect(watchInstall(fakeWindow({ userAgent: IPHONE, touchPoints: 5, standalone: true })).getNote()).toBe('none');
  });

  it('an installed app on Android or a computer is known by its display mode (9.1)', () => {
    const store = watchInstall(fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5, displayStandalone: true }));
    vi.advanceTimersByTime(PROMPT_WAIT_MS);
    expect(store.getNote()).toBe('none');
  });
});

describe('watchInstall', () => {
  it("offers the browser's own prompt when there is one, keeps the browser's banner away, and opens it once (9.1)", () => {
    const win = fakeWindow({ userAgent: DESKTOP_CHROME });
    const store = watchInstall(win);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getNote()).toBe('none');

    const event = { preventDefault: vi.fn(), prompt: vi.fn(async () => undefined) };
    win.send('beforeinstallprompt', event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(store.getNote()).toBe('prompt');
    expect(listener).toHaveBeenCalledTimes(1);

    store.prompt();
    store.prompt();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(store.getNote()).toBe('none');
  });

  it('Android gets the written instruction only after the browser has had time to offer its prompt (9.1)', () => {
    const win = fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5 });
    const store = watchInstall(win);
    expect(store.getNote()).toBe('none');
    vi.advanceTimersByTime(PROMPT_WAIT_MS - 1);
    expect(store.getNote()).toBe('none');
    vi.advanceTimersByTime(1);
    expect(store.getNote()).toBe('android-menu');
    win.send('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => undefined });
    expect(store.getNote()).toBe('prompt');
  });

  it('the note goes away as soon as the app is installed', () => {
    const win = fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5 });
    const store = watchInstall(win);
    vi.advanceTimersByTime(PROMPT_WAIT_MS);
    win.send('appinstalled');
    expect(store.getNote()).toBe('none');
  });

  it('a prompt that fails to open is not an error', async () => {
    const win = fakeWindow({ userAgent: DESKTOP_CHROME });
    const store = watchInstall(win);
    win.send('beforeinstallprompt', { preventDefault: () => {}, prompt: () => Promise.reject(new Error('no gesture')) });
    store.prompt();
    await vi.runAllTimersAsync();
    expect(store.getNote()).toBe('none');
  });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/pwa/installNote.test.ts src/pwa/env.test.ts`
Expected: FAIL, because `./installNote.ts` and `./env.ts` do not exist.

- [ ] **Step 3: Implement `src/pwa/installNote.ts` and `src/pwa/env.ts`** with the exports listed under Interfaces.

Neither file touches `window` or `navigator` itself: `env.ts` receives the window as its argument, and Task 7 passes the real one.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/pwa/installNote.test.ts src/pwa/env.test.ts`
Expected: PASS, 28 tests (19 and 9).

- [ ] **Step 5: Commit**

```bash
npm run format
npm run check
git add src/pwa/installNote.ts src/pwa/installNote.test.ts src/pwa/env.ts src/pwa/env.test.ts
git commit -m "Choose the home-screen note by what the device can do"
```

---

### Task 5: The request for persistent storage

**Files:**
- Create: `src/pwa/persist.ts`
- Test: `src/pwa/persist.test.ts`

**Interfaces:**
- Consumes: `isFirefox` from `src/pwa/installNote.ts`.
- Produces, exported from `src/pwa/persist.ts`:
  - `type PersistResult = 'granted' | 'denied' | 'skipped' | 'unavailable'`
  - `interface PersistNavigator { readonly userAgent: string; readonly storage?: { persisted?: () => Promise<boolean>; persist?: () => Promise<boolean> } }`
  - `askToPersist(nav: PersistNavigator): Promise<PersistResult>`. It never rejects and never throws, because a game must start whatever the browser says. In order: Firefox gives `'skipped'` and nothing is called (spec 9.4: Firefox would show a permission prompt); no `storage`, or no `persisted` or `persist` function, gives `'unavailable'`; `persisted()` already true gives `'granted'` without asking; otherwise the answer of `persist()` gives `'granted'` or `'denied'`; any rejection or throw gives `'unavailable'`.

Firefox is recognised by `Firefox/<digit>` in the user agent. No capability tells it apart here, and reading the name is safe in both directions: a wrong "yes" only skips a request, and no other browser uses that token. This is this plan's choice.

- [ ] **Step 1: Write the failing test**

```ts
// src/pwa/persist.test.ts
import { describe, expect, it, vi } from 'vitest';
import { askToPersist } from './persist.ts';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0';

function nav(userAgent: string, persisted: boolean, answer: boolean) {
  const storage = { persisted: vi.fn(async () => persisted), persist: vi.fn(async () => answer) };
  return { userAgent, storage };
}

describe('askToPersist (9.4)', () => {
  it('asks when storage is not yet persistent, and reports the answer (9.4)', async () => {
    const yes = nav(CHROME, false, true);
    expect(await askToPersist(yes)).toBe('granted');
    expect(yes.storage.persist).toHaveBeenCalledTimes(1);
    const no = nav(CHROME, false, false);
    expect(await askToPersist(no)).toBe('denied');
  });

  it('asks again on a later start until it is granted, and not after (9.4)', async () => {
    const refused = nav(CHROME, false, false);
    await askToPersist(refused);
    await askToPersist(refused);
    expect(refused.storage.persist).toHaveBeenCalledTimes(2);
    const granted = nav(CHROME, true, true);
    expect(await askToPersist(granted)).toBe('granted');
    expect(granted.storage.persist).not.toHaveBeenCalled();
  });

  it('never asks in Firefox, which would show a permission prompt (9.4)', async () => {
    const firefox = nav(FIREFOX, false, true);
    expect(await askToPersist(firefox)).toBe('skipped');
    expect(firefox.storage.persisted).not.toHaveBeenCalled();
    expect(firefox.storage.persist).not.toHaveBeenCalled();
  });

  it('a browser without navigator.storage, or without persist, is left alone', async () => {
    expect(await askToPersist({ userAgent: CHROME })).toBe('unavailable');
    expect(await askToPersist({ userAgent: CHROME, storage: {} })).toBe('unavailable');
  });

  it('a browser that rejects or throws never stops a game from starting', async () => {
    const rejects = { userAgent: CHROME, storage: { persisted: async () => false, persist: () => Promise.reject(new Error('no')) } };
    await expect(askToPersist(rejects)).resolves.toBe('unavailable');
    const throws = {
      userAgent: CHROME,
      storage: { persisted: (): Promise<boolean> => { throw new Error('no'); }, persist: async () => true },
    };
    await expect(askToPersist(throws)).resolves.toBe('unavailable');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/pwa/persist.test.ts`
Expected: FAIL, because `./persist.ts` does not exist.

- [ ] **Step 3: Implement `src/pwa/persist.ts`** with the exports listed under Interfaces.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/pwa/persist.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
npm run format
npm run check
git add src/pwa/persist.ts src/pwa/persist.test.ts
git commit -m "Ask the browser for persistent storage, except in Firefox"
```

---

### Task 6: The notes on Home

**Files:**
- Create: `src/pwa/HomeNotes.tsx`, `src/pwa/home-notes.css`
- Test: `src/pwa/HomeNotes.test.tsx`

**Interfaces:**
- Consumes: `Updates` and `UpdatesState` from `updates.ts`; `InstallStore` from `env.ts`; `InstallNote`, `NOTE_TEXT`, `PROMPT_LABEL` from `installNote.ts`.
- Produces: `HomeNotes(props: { updates: Pick<Updates, 'getState' | 'subscribe'>; install: InstallStore })`, a React component. Task 7 passes it to plan 3's `App` as `homeNotes`, and plan 3's Home renders it inside the element with `data-testid="home-notes"`.
- **The offline line, for plan 5:** the words are exactly `Ready to play offline`, in a `<p>` of their own inside `data-testid="home-notes"`. They show when, and only when, `navigator.serviceWorker.ready` has resolved in this page. That means a service worker for this app is active, and a worker becomes active only after its install step has stored every file of the build. On a first visit that is a second or two after the page loads; on a later visit it is at once, with or without a connection. The words never show while a first download is unfinished or has failed, where the browser has no service workers, on a browser the gate turned away, or under `npm run dev`, which has no worker. They sit on Home only, so they cannot be seen while the table is showing.

- [ ] **Step 1: Write the failing test**

```tsx
// src/pwa/HomeNotes.test.tsx
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomeNotes } from './HomeNotes.tsx';
import { type InstallNote, NOTE_TEXT } from './installNote.ts';
import type { UpdatesState } from './updates.ts';

/** A store that the test can change, in the shape both of HomeNotes's props take. */
function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => void listeners.delete(listener); },
    set(next: T) { value = next; for (const listener of listeners) listener(); },
  };
}

function setUp(note: InstallNote, state: UpdatesState = { offlineReady: false, updateReady: false }) {
  const updates = store(state);
  const install = store(note);
  const prompt = vi.fn();
  const { container } = render(
    <HomeNotes updates={{ getState: updates.get, subscribe: updates.subscribe }} install={{ getNote: install.get, subscribe: install.subscribe, prompt }} />,
  );
  return { updates, install, prompt, container };
}

describe('HomeNotes', () => {
  it('says "Ready to play offline" once that is true, and not before (9.2)', () => {
    const { updates } = setUp('none');
    expect(screen.queryByText('Ready to play offline')).toBeNull();
    act(() => updates.set({ offlineReady: true, updateReady: false }));
    expect(screen.getByText('Ready to play offline')).toBeVisible();
  });

  it.each(['ios-safari', 'ios-other', 'mac-safari', 'android-menu'] as const)("shows the %s note in the spec's words (9.1)", (note) => {
    setUp(note);
    expect(screen.getByText(NOTE_TEXT[note])).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it("offers one button that opens the browser's own prompt (9.1)", async () => {
    const { prompt } = setUp('prompt');
    await userEvent.click(screen.getByRole('button', { name: 'Add to home screen' }));
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it('shows nothing about the home screen when there is nothing to say, and never asks about an update (9.1, 9.3)', () => {
    const { container } = setUp('none', { offlineReady: false, updateReady: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('follows the note as it changes', () => {
    const { install } = setUp('none');
    act(() => install.set('android-menu'));
    expect(screen.getByText(NOTE_TEXT['android-menu'])).toBeVisible();
    act(() => install.set('none'));
    expect(screen.queryByText(NOTE_TEXT['android-menu'])).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/pwa/HomeNotes.test.tsx`
Expected: FAIL, because `./HomeNotes.tsx` does not exist.

- [ ] **Step 3: Implement `src/pwa/HomeNotes.tsx`**

The component reads both stores with React's `useSyncExternalStore` and returns a fragment of at most two things, in this order:

- when `offlineReady`: `<p className="home-note">Ready to play offline</p>`;
- for the note `'prompt'`: `<button type="button" className="home-note-button">` with the label `PROMPT_LABEL`, which calls `props.install.prompt()` when pressed; for any other note but `'none'`: `<p className="home-note">` with `NOTE_TEXT[note]`.

It shows nothing for `updateReady`: the player is never asked about an update. It imports its stylesheet:

```css
/* src/pwa/home-notes.css */
.home-note {
  margin: 12px 0 0;
  font-size: 0.875rem;
  line-height: 1.4;
}

.home-note-button {
  min-width: 44px;
  min-height: 44px;
  margin: 12px 0 0;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/pwa/HomeNotes.test.tsx`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
npm run format
npm run check
git add src/pwa/HomeNotes.tsx src/pwa/home-notes.css src/pwa/HomeNotes.test.tsx
git commit -m "Add the offline line and the home-screen note for Home"
```

---

### Task 7: Joining it to the app: offline play and privacy

**Files:**
- Create: `src/pwa/register.ts`, `e2e/pwa-kit.ts`, `e2e/offline.spec.ts`, `e2e/home-note.spec.ts`
- Modify: `src/main.tsx`, `tsconfig.app.json`, `e2e/install.spec.ts`, `playwright.config.ts`

**Interfaces:**
- Consumes: Tasks 2 to 6. From plan 3: `createController(deps)` with the three optional entries it left for this plan; `browserDeps()`; `App` with `homeNotes`; Home as `<main data-testid="home">`, which scrolls up and down when its content is taller than the screen; and from `e2e/helpers.ts` the scripted human, `waiting(page)`, `humanStep(page)`, `playUntil(page, stop)`, and `watch(page, baseURL)`, which collects console errors, page errors and requests outside the app's folder. From plan 3's screens: Home's "New game" button; the table's "Menu" button, whose dialog has a "Settings" button; the Settings line with `data-testid="version"`; and the words "simpler method" that Settings shows when the computer players fell back. The two scans of this task use `AxeBuilder` from `@axe-core/playwright`, as Task 2's does.
- Produces:
  - `updates: Updates`, exported from `src/pwa/register.ts`: the one `createUpdates` for the real browser.
  - Plan 3's three entries, filled in by `src/main.tsx`. `atSafePoint(where)` is `updates.applyUpdateNow(where)`. Plan 3 calls it with `'home'` each time Home is shown and with `'deal'` before each next hand is dealt, and waits for it in both places: at Home, "Continue game" and "New game" do nothing until it settles. `onGameStarted` asks for persistent storage. `switchedAt` is what `takeSwitchedAt` read when the page started: with `'home'` plan 3 opens the app on Home, and with `'deal'` it deals the next hand at once, both without "Tap to carry on".
  - `<html data-app-version="...">`, set by `src/main.tsx` from `__APP_VERSION__`. The browser tests read it to tell one build from the next without leaving the table. This attribute is this plan's addition.
  - `e2e/pwa-kit.ts`, the helpers below, used again in Tasks 8 and 9.

- [ ] **Step 1: Write the shared helpers**

```ts
// e2e/pwa-kit.ts
// What this plan's browser tests share. They play through plan 3's scripted human (e2e/helpers.ts) and treat the
// saved game as text, so nothing here needs to know its shape.
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { humanStep, playUntil } from './helpers.ts';

/** A fixed first deal and no pauses (spec 8.2). Added to the app's address. */
export const GAME = '?seed=000102030405060708090a0b0c0d0e0f&pace=off';

/** The saved game exactly as the app stored it, or null when there is none. */
export const savedText = (page: Page): Promise<string | null> => page.evaluate(() => localStorage.getItem('pepper:save'));

/** Plays on until it is the human's turn to play a card, plays one, and waits until that has been saved. */
export async function playACard(page: Page): Promise<void> {
  await playUntil(page, 'play');
  const before = await savedText(page);
  await humanStep(page);
  await expect.poll(() => savedText(page)).not.toBe(before);
}

/** From Home: starts a new game, plays one card, and stops at the human's next turn, where nothing moves by itself. */
export async function startAHand(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New game' }).click();
  await playACard(page);
  await playUntil(page, 'play');
}

/** Resolves once a service worker controls the page. */
export async function controlled(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** Waits until the page is running this version and has finished loading. main.tsx stamps the version on <html>. */
export async function expectVersion(page: Page, version: string): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-app-version', version);
  await page.waitForLoadState('load');
}

/**
 * "The player switches away and comes back." A page under Playwright never becomes hidden, so the state and the
 * event are set by hand. The app's own listener, and everything it then does, are real.
 */
export async function comeBackToTheFront(page: Page): Promise<void> {
  await page.evaluate(() => {
    const set = (state: DocumentVisibilityState): void => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    set('hidden');
    set('visible');
  });
}

/** Every file in Cache Storage, as a path inside the app's folder, sorted. */
export function cachedFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const folder = new URL('./', location.href).pathname;
    const files: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) files.push(new URL(request.url).pathname.slice(folder.length));
    }
    return files.sort();
  });
}

/** True once a newer version has been downloaded and is waiting. */
export function updateWaiting(page: Page): Promise<boolean> {
  return page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
}

/** Every file of a build except the service worker and its library, which the browser keeps by itself. Sorted. */
export function builtFiles(dir = 'dist'): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => file !== 'sw.js' && !/^workbox-[\w-]+\.js$/.test(file))
    .sort();
}
```

- [ ] **Step 2: Write the failing tests**

The fourth test is the control for the third: with service workers blocked, the same reload fails.

```ts
// e2e/offline.spec.ts
import { expect, test } from '@playwright/test';
import { waiting, watch } from './helpers.ts';
import { builtFiles, cachedFiles, controlled, GAME, playACard, savedText, startAHand } from './pwa-kit.ts';

test('the service worker controls the page and has stored every file of the build (9.2, 11.1 item 6)', async ({ page, baseURL }) => {
  await page.goto('./');
  await controlled(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(`${baseURL}sw.js`);
  // The cache carries this app's own name and folder: all of an account's sites share one origin (8.2).
  expect(await page.evaluate(() => caches.keys())).toEqual([`pepper-precache-v2-${baseURL}`]);
  const built = builtFiles();
  expect(built).toContain('index.html');
  expect(built).toContain('manifest.webmanifest');
  // Every file: so the computer players' worker and every icon are stored, whatever they are called.
  expect(await cachedFiles(page)).toEqual(built);
});

test('"Ready to play offline" shows on Home, and by then every file is stored (9.2)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  expect(await cachedFiles(page)).toEqual(builtFiles());
});

test('once ready, a reload with the network off still starts the app and it still plays (9.2, 11.1 item 5)', async ({ page, context, baseURL }) => {
  // Console errors, page errors, and requests outside the app's folder: all three, from the first load on.
  const problems = watch(page, baseURL!);
  await page.goto('./' + GAME);
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');

  await context.setOffline(true);
  const notFromTheWorker: string[] = [];
  page.on('response', (response) => {
    if (!response.fromServiceWorker()) notFromTheWorker.push(response.url());
  });
  page.on('requestfailed', (request) => notFromTheWorker.push(`failed: ${request.url()}`));
  await page.reload();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await startAHand(page); // a card is played, and the computer players have answered
  // They ran in their own worker, whose file came from the stored copy: the app did not fall back (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('version')).toBeVisible();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  expect(notFromTheWorker).toEqual([]);
  expect(problems).toEqual([]);
});

test.describe('the control: service workers blocked', () => {
  test.use({ serviceWorkers: 'block' });

  test('the app still plays with a connection, never says ready, and the same reload fails without one', async ({ page, context }) => {
    await page.goto('./' + GAME);
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('home-notes')).not.toContainText('Ready to play offline');
    await startAHand(page);
    await context.setOffline(true);
    const outcome = await page.reload().then(() => 'reloaded', () => 'failed');
    expect(outcome).toBe('failed');
  });
});

test('starting a game asks the browser for persistent storage, and not before (9.4)', async ({ page }) => {
  await page.addInitScript(() => {
    const persist = navigator.storage.persist.bind(navigator.storage);
    navigator.storage.persist = () => {
      document.documentElement.dataset.persistAsked = 'yes';
      return persist();
    };
  });
  await page.goto('./' + GAME);
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-persist-asked', 'yes');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-persist-asked', 'yes');
});

test("nothing is asked of any address outside the app's own folder (9.6, 11.1 item 5)", async ({ page, context, baseURL }) => {
  const asked: string[] = [];
  context.on('request', (request) => asked.push(request.url()));
  await page.goto('./' + GAME);
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  await startAHand(page);
  await page.reload();
  await playACard(page);
  expect(asked.length).toBeGreaterThan(builtFiles().length); // the listener saw the page's requests and the worker's
  expect(asked.filter((url) => !url.startsWith(baseURL!))).toEqual([]);
});

test('a device that dropped the offline files keeps the saved game, and stores the files again (9.2)', async ({ page }) => {
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page);
  const saved = await savedText(page);
  expect(saved).not.toBeNull();

  // What a device does to an app left unopened for weeks: the offline copy goes, the saved game stays.
  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
    for (const name of await caches.keys()) await caches.delete(name);
  });
  expect(await cachedFiles(page)).toEqual([]);

  await page.reload(); // with a connection: the app loads from the network
  expect(await waiting(page)).toBe('carry-on'); // the app opened on the saved game
  expect(await savedText(page)).toBe(saved);
  await controlled(page);
  expect(await cachedFiles(page)).toEqual(builtFiles());
  await playACard(page); // and the game goes on
});
```

Add these two tests to the end of `e2e/install.spec.ts`, and `import AxeBuilder from '@axe-core/playwright';` to the top of it. They run in full Chromium, the only place where the browser really sends its prompt event. The button gets a scan of its own because it does not look like Home's other buttons, which plan 3's scan covers.

```ts
test('where the browser offers its own prompt, Home shows one button that opens it (9.1)', async ({ page }) => {
  await page.addInitScript(() => {
    // Runs before the app's own listener and sees the same event: counts how often the prompt is opened.
    window.addEventListener('beforeinstallprompt', (event) => {
      (event as Event & { prompt: () => Promise<unknown> }).prompt = () => {
        document.documentElement.dataset.promptsOpened = String(Number(document.documentElement.dataset.promptsOpened ?? '0') + 1);
        return Promise.resolve();
      };
    });
  });
  await page.goto('./');
  const button = page.getByTestId('home-notes').getByRole('button', { name: 'Add to home screen' });
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-prompts-opened', '1');
  await expect(button).toBeHidden(); // a prompt can be opened once
});

test('no serious accessibility problem: Home with the "Add to home screen" button (11.1 item 10)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('home-notes').getByRole('button', { name: 'Add to home screen' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
```

The longest note on the smallest screen gets a file of its own. Plan 3 lets Home scroll for exactly this.

```ts
// e2e/home-note.spec.ts
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { NOTE_TEXT } from '../src/pwa/installNote.ts';
import { GAME, startAHand } from './pwa-kit.ts';

// Safari on an iPhone, as src/pwa/env.ts knows it: Safari's own user agent, navigator.standalone, and a touch screen.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';

test.use({ viewport: { width: 320, height: 450 }, userAgent: IPHONE });

/** All of it on the screen. Not 1: positions are fractions of a pixel, and a browser may cut a hair's breadth off an edge. */
const WHOLE = { ratio: 0.99 };

/** Opens Home at its tallest: a game to continue, the offline line, and the longest of the notes. */
async function openTallestHome(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'standalone', { configurable: true, get: () => false });
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { configurable: true, get: () => 5 });
  });
  await page.goto('./' + GAME);
  await startAHand(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Home' }).click();
  const notes = page.getByTestId('home-notes');
  await expect(notes).toContainText('Ready to play offline');
  await expect(notes).toContainText(NOTE_TEXT['ios-safari']);
}

test('on the smallest phone the whole iPhone note can be scrolled into view, and the buttons keep their size (9.1)', async ({ page }) => {
  await openTallestHome(page);
  const home = page.getByTestId('home');
  const note = page.getByTestId('home-notes').getByText(NOTE_TEXT['ios-safari']);
  await note.scrollIntoViewIfNeeded();
  await expect(note).toBeInViewport(WHOLE);

  const buttons = await home.getByRole('button').all();
  expect(buttons).toHaveLength(4);
  for (const button of buttons) {
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport(WHOLE);
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }

  // Only Home itself was scrolled, which a finger can do. The page behind it is fixed and did not move.
  expect(await home.evaluate((element) => getComputedStyle(element).overflowY)).toBe('auto');
  const behind = await page.evaluate(() => [window.scrollY, document.documentElement.scrollTop, document.body.scrollTop, document.getElementById('root')!.scrollTop]);
  expect(behind).toEqual([0, 0, 0, 0]);
});

// Plan 3's scan of every screen (its e2e/a11y.spec.ts) sees Home without these notes. Same scan, same report.
test('no serious accessibility problem: Home with the offline line and the iPhone note (11.1 item 10)', async ({ page }) => {
  await openTallestHome(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
```

In `playwright.config.ts`, add `/offline\.spec\.ts/` to the `testMatch` list of the project `root`: spec 11.1 item 5 asks for offline play from a folder and from a root.

- [ ] **Step 3: Run the tests to see them fail**

Run: `npm run build`, then `npx playwright test offline install home-note`
Expected: FAIL, 16 failed and 4 passed. Nothing registers the service worker yet, Home has no notes, and nothing asks for persistent storage. The control in `offline.spec.ts` (once in each of `folder` and `root`) and the two older tests in `install.spec.ts` pass.

- [ ] **Step 4: Join `src/pwa/` to the app**

In `tsconfig.app.json`, the `types` list becomes `["vite/client", "vite-plugin-pwa/vanillajs"]`. That declares the module `virtual:pwa-register`.

```ts
// src/pwa/register.ts
// The only file that imports the plugin's virtual module, so that everything else can be tested without the plugin.
import { registerSW } from 'virtual:pwa-register';
import { createUpdates } from './updates.ts';

export const updates = createUpdates({
  registerSW,
  container: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  doc: document,
  reload: () => window.location.reload(),
  session: () => window.sessionStorage,
});
```

`src/main.tsx` (Task 2's file) changes in five places:

1. It imports `watchInstall` from `./pwa/env.ts`, `HomeNotes` from `./pwa/HomeNotes.tsx`, `askToPersist` from `./pwa/persist.ts`, `updates` from `./pwa/register.ts` and `takeSwitchedAt` from `./pwa/updates.ts`.
2. Above the check of `window.__tooOld`, it stamps the version on the page.
3. Inside the check, it reads the device, and `createController` gets everything `browserDeps()` gives, with the three entries plan 3 left for this plan added.
4. `App` gets `homeNotes={<HomeNotes updates={updates} install={install} />}` in place of `homeNotes={null}`.
5. The last line, which sets `__appStarted`, becomes a block that also starts the updates. Both are skipped when the first screen failed: nothing is registered once `__tooOld` is set.

```tsx
// Read by the browser tests, which must tell one build from the next without leaving the table.
document.documentElement.dataset.appVersion = __APP_VERSION__;
```

```tsx
  const install = watchInstall(window);
  const controller = createController({
    ...browserDeps(),
    // Home, and the gap between two hands: the only places where a new version may take over (spec 9.3).
    atSafePoint: (where) => updates.applyUpdateNow(where),
    onGameStarted: () => void askToPersist(navigator),
    // Set when this page load is the reload that made such a switch. The player is then asked nothing.
    switchedAt: takeSwitchedAt(() => window.sessionStorage),
  });
```

Plan 3's controller calls `atSafePoint('home')` while it is being made, when the app opens on Home. `updates.start()` has not run by then, so that call settles at once and cannot start a switch on the way in.

```tsx
  // A first screen that failed has set __tooOld through the gate's backstop. Then nothing more starts.
  if (!window.__tooOld) {
    window.__appStarted = true;
    updates.start();
  }
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm run build`, then `npx playwright test offline install home-note too-old manifest`
Expected: PASS, 36 tests: 7 offline tests in each of `folder` and `root`, 4 in `install`, 2 for the note, 12 for the "too old" line, and 4 for the manifest. Three of them are scans, one in each of `too-old`, `home-note` and `install`. A scan that fails names the rule and the element: change the screen, never the test. The "too old" tests now also prove that a browser the gate turned away gets no service worker, and that a page whose first screen failed gets none either. To see the second: put `updates.start();` outside its block, build, and run `npx playwright test too-old`. "A first screen that fails" then reports `workers: 1`. Put it back and build.

The note test leans on plan 3's rule that Home scrolls. To see that, take `overflow-y: auto;` out of the `.home` rule in `src/ui/shell.css`, build, and run `npx playwright test home-note`: it reports `visible` where it expects `auto`. Put the line back and build.

- [ ] **Step 6: Commit**

```bash
npm run format
npm run check
git add src/pwa/register.ts src/main.tsx tsconfig.app.json playwright.config.ts e2e/pwa-kit.ts e2e/offline.spec.ts e2e/home-note.spec.ts e2e/install.spec.ts
git commit -m "Register the service worker and show the notes on Home, with offline and privacy tests"
```

---

### Task 8: Updates in the browser

**Files:**
- Create: `e2e/static-server.ts`, `e2e/updates.spec.ts`
- Modify: `playwright.config.ts`

**Interfaces:**
- Consumes: `e2e/pwa-kit.ts`; plan 3's `e2e/helpers.ts`; the `APP_VERSION` override of the build (plan 3's `vite.config.ts`); the result panel, whose one button deals the next hand; the menu's "Home" button and Home's "Continue game" button; and the elements `data-testid="home"` and `data-testid="table"`, of which the app shows one at a time.
- Produces:
  - The project `updates` in `playwright.config.ts`, and the entry `/updates\.spec\.ts/` in `OWN_PROJECT`.
  - Exported from `e2e/static-server.ts`:

```ts
export interface StaticServer {
  /** Serves another folder from now on, as a new release does. */
  serve(dir: string): void;
  /** Every request whose path ends with one of these gets a 503, until this is called again. */
  failOn(endings: string[]): void;
  /** The paths that were answered with a 503, in order. */
  readonly failed: string[];
  close(): Promise<void>;
}
export function startServer(options: { dir: string; port: number; base: string }): Promise<StaticServer>;
```

- [ ] **Step 1: Write the test server**

Vite's preview server cannot swap the build it serves, and it does not send the caching header GitHub Pages sends. `e2e/static-server.ts` is a small server on `node:http` alone that behaves like GitHub Pages for a project site:

- A request for `base` without its closing slash is answered 301, to `base`. Any other path outside `base` is a plain 404.
- A path ending with one of the `failOn` endings is added to `failed` and answered 503.
- `base` itself, or a path ending in a slash, gives the `index.html` there. A path that leaves the served folder, or names no file, is a 404.
- Every file is answered 200 with `Cache-Control: max-age=600` and a content type by its ending: `.html` `text/html; charset=utf-8`, `.js` `text/javascript; charset=utf-8`, `.css` `text/css; charset=utf-8`, `.webmanifest` `application/manifest+json; charset=utf-8`, `.svg` `image/svg+xml`, `.png` `image/png`, `.ico` `image/x-icon`, anything else `application/octet-stream`. A browser refuses a service worker served as anything but JavaScript.
- It listens on the host name `localhost`, not on an address, so that Node and the browser mean the same loopback address.
- `close()` calls the server's `closeAllConnections()` and then `close()`, so the port is free for the next test at once.

- [ ] **Step 2: Write the tests**

In `playwright.config.ts`, `OWN_PROJECT` becomes `[/install\.spec\.ts/, /updates\.spec\.ts/]`, and this project is added after `install`:

```ts
    // Two builds of the app and a server of the tests' own. One test at a time: they share its port.
    // The longer limit is for the test that starts and stops a whole browser twice.
    { name: 'updates', testMatch: /updates\.spec\.ts/, timeout: 120_000, fullyParallel: false, use: { baseURL: 'http://localhost:4319/pepper/' } },
```

```ts
// e2e/updates.spec.ts
// Runs only in the "updates" project. These tests make two builds of the app that differ only in their version,
// and serve them from a server of their own that behaves like GitHub Pages, on port 4319.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type Page, test } from '@playwright/test';
import { humanStep, playUntil, waiting } from './helpers.ts';
import { builtFiles, cachedFiles, comeBackToTheFront, controlled, expectVersion, GAME, playACard, savedText, startAHand, updateWaiting } from './pwa-kit.ts';
import { startServer, type StaticServer } from './static-server.ts';

const OLD = 'old-for-test';
const NEW = 'new-for-test';
/** Longer than the second a switch takes. Used where the test must see that nothing happens. */
const LONGER_THAN_A_SWITCH = 1500;

let work: string;
let server: StaticServer;
const built = (version: string): string => join(work, version);

/** Builds the app with this version into its own folder. Vite is run by Node, with no shell in between. */
function build(version: string): void {
  const vite = join('node_modules', 'vite', 'bin', 'vite.js');
  execFileSync(process.execPath, [vite, 'build', '--outDir', built(version), '--emptyOutDir', '--logLevel', 'error'], {
    env: { ...process.env, APP_VERSION: version },
    stdio: 'inherit',
  });
}

/** Counts how many times the page has loaded, the first time included. */
function countLoads(page: Page): { count: number } {
  const loads = { count: 0 };
  page.on('load', () => loads.count++);
  return loads;
}

// One at a time and in order: the tests share one port.
test.describe.configure({ mode: 'default' });

test.beforeAll(() => {
  test.setTimeout(120_000);
  // The system's temporary folder, because on Windows a browser profile on a long path cannot store a service worker.
  work = mkdtempSync(join(tmpdir(), 'pepper-'));
  build(OLD);
  build(NEW);
});
// Windows lets go of a closed browser's profile a moment late: hence the retries.
test.afterAll(() => { rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
test.beforeEach(async () => { server = await startServer({ dir: built(OLD), port: 4319, base: '/pepper/' }); });
test.afterEach(async () => { await server.close(); });

test('an app that was fully closed starts on the new version with the hand intact (9.3, 11.1 item 7)', async ({ baseURL }) => {
  const profile = join(work, 'profile');
  let context = await chromium.launchPersistentContext(profile, { baseURL });
  let page = context.pages()[0] ?? (await context.newPage());
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page); // a game is started, and left in the middle of a hand
  const saved = await savedText(page);
  await expectVersion(page, OLD);

  server.serve(built(NEW)); // the next version is released
  await page.reload(); // the app is opened: it looks for a new version and downloads it
  await expect.poll(() => updateWaiting(page)).toBe(true);
  await expectVersion(page, OLD);
  await context.close(); // closed: the whole browser, not only the page

  context = await chromium.launchPersistentContext(profile, { baseURL });
  page = context.pages()[0] ?? (await context.newPage());
  await page.goto('./' + GAME);
  await expectVersion(page, NEW);
  expect(await waiting(page)).toBe('carry-on'); // it opened on the saved hand
  expect(await savedText(page)).toBe(saved);
  expect(await updateWaiting(page)).toBe(false);
  await playACard(page); // and the hand goes on
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('version')).toHaveText(`Version ${NEW}`);
  await context.close();
});

test('an app left open in the middle of a hand keeps the old version until the hand ends, then runs the new one and asks nothing (9.3, 11.1 item 7)', async ({ page }) => {
  const loads = countLoads(page);
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page);
  await expectVersion(page, OLD);

  server.serve(built(NEW));
  await comeBackToTheFront(page); // the app looks for a new version and downloads it
  await expect.poll(() => updateWaiting(page)).toBe(true);

  await playUntil(page, 'result'); // the rest of the hand
  await page.waitForTimeout(LONGER_THAN_A_SWITCH);
  await expectVersion(page, OLD);
  expect(loads.count).toBe(1);
  expect(await updateWaiting(page)).toBe(true);

  const atTheResult = await savedText(page);
  await humanStep(page); // "Next hand". Between hands: the switch happens here
  await expectVersion(page, NEW);
  expect(loads.count).toBe(2); // activated and reloaded in one step
  expect(await updateWaiting(page)).toBe(false);
  // The player is asked nothing (9.3): the hand that "Next hand" asked for has been dealt, with no "Tap to carry on".
  // A request for a tap stays until it is tapped, so none showing now means none was shown.
  expect(['carry-on', 'result']).not.toContain(await waiting(page));
  expect(await savedText(page)).not.toBe(atTheResult);
  await playACard(page); // and it is played on the new version
});

test('a switch made at Home comes back to Home, never into the middle of a hand, and asks nothing (9.3)', async ({ page }) => {
  const loads = countLoads(page);
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page); // in the middle of a hand, with the human to play
  const saved = await savedText(page);

  server.serve(built(NEW));
  await comeBackToTheFront(page);
  await expect.poll(() => updateWaiting(page)).toBe(true);

  await page.getByRole('button', { name: 'Menu' }).click();
  // "Continue game" is tapped the moment Home shows it: sooner than any player could, and while the switch that
  // Home started is still under way. After that tap, the table must not come back in this page.
  await page.evaluate(() => {
    let tapped = false;
    new MutationObserver(() => {
      if (tapped) {
        if (document.querySelector('[data-testid="table"]')) sessionStorage.setItem('pepper-test:table-after-tap', 'yes');
        return;
      }
      const button = [...document.querySelectorAll('button')].find((each) => each.textContent === 'Continue game');
      if (!button) return;
      tapped = true;
      sessionStorage.setItem('pepper-test:tapped', 'yes');
      button.click();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Home' }).click(); // a safe point: the switch starts

  await expectVersion(page, NEW);
  await expect(page.getByTestId('home')).toBeVisible(); // back on Home, on the new version
  await expect(page.getByTestId('table')).toHaveCount(0);
  const seen = await page.evaluate(() => [sessionStorage.getItem('pepper-test:tapped'), sessionStorage.getItem('pepper-test:table-after-tap')]);
  expect(seen).toEqual(['yes', null]); // the tap was made, and it did not put the player in the hand before the reload
  expect(await savedText(page)).toBe(saved);

  await page.waitForTimeout(LONGER_THAN_A_SWITCH);
  expect(loads.count).toBe(2); // one reload: Home shown again on the way in did not start another switch
  expect(await updateWaiting(page)).toBe(false);

  await page.getByRole('button', { name: 'Continue game' }).click();
  expect(await waiting(page)).toBe('play'); // straight back in the hand: no "Tap to carry on"
  await playACard(page);
});

test('two tabs: when one switches at its safe point, the other is not reloaded in the middle of its hand (9.3)', async ({ context, page }) => {
  const loads = countLoads(page);
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page); // the first tab stays in the middle of this hand, with the human to play
  const other = await context.newPage();
  await other.goto('./' + GAME); // the same saved game, in a second tab

  server.serve(built(NEW));
  await comeBackToTheFront(page);
  await expect.poll(() => updateWaiting(page)).toBe(true);

  await playUntil(other, 'result');
  await humanStep(other); // "Next hand": the second tab reaches a safe point and switches
  await expectVersion(other, NEW);

  await page.waitForTimeout(LONGER_THAN_A_SWITCH);
  await expectVersion(page, OLD);
  await playUntil(page, 'result'); // the first tab finishes its hand on the old version
  expect(loads.count).toBe(1);
  await humanStep(page); // its own safe point
  await expectVersion(page, NEW);
  expect(loads.count).toBe(2);
});

test('a first visit that loses its connection half way never says ready, and the next visit finishes the job (9.2)', async ({ page }) => {
  server.failOn(['pwa-512x512.png']); // a file that only the service worker asks for
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible(); // the app itself is up
  await expect.poll(() => server.failed.length).toBeGreaterThan(0);
  // The browser throws away a worker whose first install failed.
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) === undefined)).toBe(true);
  await expect(page.getByTestId('home-notes')).not.toContainText('Ready to play offline');

  server.failOn([]); // the connection is back
  await page.reload();
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  await controlled(page);
  expect(await cachedFiles(page)).toEqual(builtFiles(built(OLD)));
});
```

- [ ] **Step 3: Run the tests**

Run: `npx playwright test --project updates`
Expected: PASS, 5 tests. They build their own two copies of the app from the source as it stands, so what is in `dist` does not matter to them. The logic they test was written in Tasks 3 and 7, so they pass at once. The next step shows that they can fail.

- [ ] **Step 4: See the tests fail without the safe point, and without the note**

In `src/main.tsx`, delete the line that begins `atSafePoint:`. Run: `npx playwright test --project updates`
Expected: FAIL, 3 failed and 2 passed. "Left open in the middle of a hand", "a switch made at Home" and "two tabs" never reach the new version. Put the line back.

Then delete the line that begins `switchedAt:` and run the same command. These tests build with Vite alone, so the import left unused does not stop them.
Expected: FAIL, 2 failed and 3 passed. After its switch, "left open in the middle of a hand" finds "Tap to carry on", and "a switch made at Home" comes back on the table, in the middle of the hand. Put the line back and run again: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
npm run format
npm run check
git add playwright.config.ts e2e/static-server.ts e2e/updates.spec.ts
git commit -m "Test updates in the browser: closed and reopened, left open, at Home, two tabs, a broken first download"
```

A limit that stays, by design: a second tab that sits on Home and has not yet started a computer player when another tab switches versions can no longer fetch the old version's worker file. Its computer players then use the simpler method (spec 7.4) until that tab reaches its own safe point, which for a tab on Home is its next visit to Home or its next hand.

---

### Task 9: Keeping to the floor

**Files:**
- Create: `.browserslistrc`, `stylelint.config.js`, `scripts/check-inline-es5.ts`, `e2e/fallbacks.spec.ts`
- Modify: `package.json`, `package-lock.json`, `vite.config.ts`, `eslint.config.js`, `src/ui/*.css` (plan 3's stylesheets, wherever the CSS check names a line)

**Interfaces:**
- Consumes: the gate of Task 2; plan 3's stylesheets and its full-screen shell (`#root` fills the screen, the body is fixed); `e2e/pwa-kit.ts`.
- Produces:
  - `npm run lint:css`: the CSS check alone.
  - `npm run check:floor`: every check of spec 8.4 against a fresh build. It starts with `npm run build`, so it needs no build before it and leaves a fresh `dist` behind. Plan 5 runs it on GitHub straight after `npm run check`. It takes 10 to 40 seconds on the development machine, depending on what else the machine is doing. In order it runs: the build (type-check against ES2022, then the build to the floor's target); `npm run lint`, which from this task on reports browser features newer than the floor; `npm run lint:css`; the syntax check of the built module scripts; the syntax check of the service worker's two classic scripts; and the ES5 check of the scripts written inside `dist/index.html`.

What each part is for: the build target only rewrites newer syntax. The type-check against the ES2022 library is the net for built-in methods (`toSorted`, `findLast`). The tools added here are the net for browser features, for CSS, and for syntax that slipped past the build. They have gaps (the CSS check, for one, does not report `container-type`), so they are a net and not a proof. Task 10 runs the real old engines.

- [ ] **Step 1: Install the tools**

Run: `npm install --save-dev --save-exact eslint-plugin-compat@7.0.2 stylelint@18.2.0 stylelint-no-unsupported-browser-features@8.1.2 es-check@9.9.1 acorn@8.19.0`
Expected: the five appear in `devDependencies` with exact versions.

- [ ] **Step 2: Write the floor down for the tools**

```
# .browserslistrc
# The oldest browsers the app supports (spec section 3). Read by the lint tools.
# Keep in step with build.target in vite.config.ts and the gate in index.html.
chrome >= 100
edge >= 100
firefox >= 115
safari >= 15.4
ios_saf >= 15.4
```

In `vite.config.ts`, add this entry to the object given to `defineConfig`. Leave CSS minification on: it is what lowers the CSS to the floor and keeps the written fallbacks.

```ts
  build: {
    // The floor of spec section 3. Keep in step with .browserslistrc and with the gate in index.html.
    target: ['chrome100', 'edge100', 'firefox115', 'safari15.4', 'ios15.4'],
  },
```

Spec section 3 names Chrome 100 and Safari and iOS 15.4, and "current" Edge and Firefox. Edge 100 and Firefox 115 are this plan's choice for the tools, which need a number: Edge shares Chrome's engine, and Firefox 115 is an extended-support release.

The gate does not hold Firefox to 115. It tests features, not names, and the newest of its five reached Firefox in version 104. So Firefox 104 to 114 pass the gate, although the tools check against 115. That is accepted, for three reasons. The spec promises those versions nothing. The syntax the build writes is held down by Chrome 100 and Safari 15.4, which are in the same list. And if the app still fails to start there, the gate's backstop shows the line. One difference is known from compatibility data and was not run: before Firefox 114 a module worker does not start, so there the computer players use the simpler method of spec 7.4.

- [ ] **Step 3: Check browser features in the source**

In `eslint.config.js`, import the plugin (`import compat from 'eslint-plugin-compat';`) and add this block as the last entry of the list:

```js
  {
    // Browser features newer than the floor in .browserslistrc. Tests run in Node and jsdom, never in an old browser.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/engine/testkit.ts'],
    extends: [compat.configs['flat/recommended']],
  },
```

Run: `npm run lint`
Expected: no problems. If it reports a feature in code from an earlier plan, that feature needs a fallback or has to go: do not switch the rule off.

- [ ] **Step 4: Check the CSS**

```js
// stylelint.config.js
/** @type {import('stylelint').Config} */
export default {
  plugins: ['stylelint-no-unsupported-browser-features'],
  // A comment that switches the rule off must say what the fallback is, and must still be needed.
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  rules: {
    // The browsers come from .browserslistrc.
    'plugin/no-unsupported-browser-features': [
      true,
      {
        severity: 'error',
        // Without this every "overflow" is reported: Safari 15.4 lacks one rarely used value of it.
        ignorePartialSupport: true,
        ignore: [
          'css-nesting', // the build flattens nesting for this floor
          'css-media-range-syntax', // the build rewrites these to min-width and max-width
          'css-touch-action', // reported for desktop Safari in every version; iPhone and iPad have had it since 9.3
        ],
      },
    ],
  },
};
```

Add to the `scripts` of `package.json`: `"lint:css": "stylelint \"src/**/*.css\""`.

Run: `npm run lint:css`
Expected: FAIL. It reports every use of three features the floor lacks: `text-size-adjust`, `css-overscroll-behavior`, and `viewport-unit-variants` (the `dvh` unit). With the rules plan 3's Task 8 fixes for `src/ui/shell.css` that is six lines: `text-size-adjust` once; `overscroll-behavior` on the body, on Home and on the body of a sheet; and `dvh` twice, on the `@supports` line and on the declaration inside it. If plan 3's implementer used one of these features anywhere else, that line is reported too and is treated the same way.

- [ ] **Step 5: State each fallback where the feature is used**

A feature the floor lacks may stay only where a fallback is written beside it. Then the line above it gets a comment that switches the rule off for that one line and says what the fallback is. For each reported line, first find the fallback in the stylesheet. If there is none, write one or take the feature out. The comments, each on the line above the declaration it names:

```css
  /* stylelint-disable-next-line plugin/no-unsupported-browser-features -- Safari reads the -webkit- line above; Firefox on a computer does not resize text by itself */
  text-size-adjust: 100%;

  /* stylelint-disable-next-line plugin/no-unsupported-browser-features -- Safari 15 ignores this; the fallback is the fixed body with overflow hidden, which cannot scroll or bounce */
  overscroll-behavior: none;

/* stylelint-disable-next-line plugin/no-unsupported-browser-features -- Chrome 100 to 107 skip this block and keep height: 100% from above */
@supports (height: 100dvh) {
  #root {
    /* stylelint-disable-next-line plugin/no-unsupported-browser-features -- inside @supports; the fallback is height: 100% above */
    height: 100dvh;
  }
}

  /* stylelint-disable-next-line plugin/no-unsupported-browser-features -- Safari 15 ignores this; the page behind is a fixed body that cannot scroll */
  overscroll-behavior: contain;
```

The last comment goes above every use of `overscroll-behavior: contain`, each of which sits on something that scrolls inside the fixed body.

Run: `npm run lint:css`
Expected: no problems. A comment without a reason, or one that is no longer needed, is itself reported.

- [ ] **Step 6: Check the syntax of what was built**

The gate in `index.html` must stay ES5 or it fails in the very browsers it is for. `scripts/check-inline-es5.ts` proves it on the built page. Usage: `node scripts/check-inline-es5.ts <html file>`.

- With no file named, it prints `Usage: node scripts/check-inline-es5.ts <html file>` to standard error and exits 2.
- It takes every `<script>` element of the file that has neither `type="module"` nor a `src` attribute, numbers them from 1, and parses the text of each with acorn: `parse(code, { ecmaVersion: 5, sourceType: 'script' })`.
- For each one that parses it prints `ok    inline script <n>: ES5`. When the tag has attributes they follow the number in brackets, as in `inline script 2 (nomodule)`. For one that does not parse it prints `FAIL  inline script <n>: <acorn's message>`.
- A file with no such script at all is a failure too, so that the check cannot pass by finding nothing: `FAIL  <file>: no script written inside the page was found`.
- It exits 0 when every script parsed, and 1 otherwise.

Add to the `scripts` of `package.json`:

```json
"check:floor": "npm run build && npm run lint && npm run lint:css && es-check es2021 --module \"dist/assets/*.js\" && es-check es2021 dist/sw.js \"dist/workbox-*.js\" && node scripts/check-inline-es5.ts dist/index.html"
```

ES2021 is the newest edition of JavaScript that every browser at the floor reads in full. The service worker and its library are classic scripts, not modules, so they are checked without `--module`.

Run: `npm run check:floor`
Expected: exit code 0. Each of the two syntax checks prints `ES-Check passed! All files are ES12 compatible.` (ES12 is ES2021), and the last two lines are:

```
ok    inline script 1: ES5
ok    inline script 2 (nomodule): ES5
```

- [ ] **Step 7: See each check fail**

Each probe is a file made for one run and deleted straight after. Do them one at a time.

| Make this file | with this content | Run | Expected |
|---|---|---|---|
| `src/probe.ts` | `export const probe = new CompressionStream('gzip');` | `npm run lint` | FAIL: `CompressionStream is not supported in Safari 15.4, iOS Safari 15.4  compat/compat` |
| `src/probe.css` | `.probe { height: 100dvh; }` | `npm run lint:css` | FAIL: `Unexpected browser feature "viewport-unit-variants" is not supported by Edge 100-107, Chrome 100-107` |
| `dist/assets/probe.js` | `class Probe { static { Probe.ready = true; } }` | `npx es-check es2021 --module "dist/assets/*.js"` | FAIL: `ES-Check: there were 1 ES version matching errors.` |
| `dist/workbox-probe.js` | the same | `npx es-check es2021 dist/sw.js "dist/workbox-*.js"` | FAIL: the same line |
| `probe.html` | `<script>const f = () => 1;</script>` | `node scripts/check-inline-es5.ts probe.html` | `FAIL  inline script 1: The keyword 'const' is reserved (1:0)`, exit code 1 |

Then run `git status --short` and see that no probe is left.

- [ ] **Step 8: Test the two fallbacks the spec names**

Spec 8.4 names two: the viewport-height unit on Chrome before 108, and stopping the page bouncing in Safari 15. No current browser lacks them, so the test takes the feature out of the stylesheet on its way to the browser.

```ts
// e2e/fallbacks.spec.ts
// A browser that does not know a CSS feature drops every declaration that uses it. These tests do the same to the
// built stylesheet on its way to a current browser, and then look at the written fallback doing its work.
import { expect, type Page, test } from '@playwright/test';
import { GAME, startAHand } from './pwa-kit.ts';

test.use({ viewport: { width: 320, height: 450 }, serviceWorkers: 'block' });

/** Serves the app's stylesheet with one piece of text replaced, and returns what was served. */
async function serveStylesWithout(page: Page, feature: string, replacement: string): Promise<string[]> {
  const served: string[] = [];
  await page.route('**/assets/*.css', async (route) => {
    const response = await route.fetch();
    const css = (await response.text()).replaceAll(feature, replacement);
    served.push(css);
    await route.fulfill({ response, body: css });
  });
  return served;
}

const shell = (page: Page) =>
  page.evaluate(() => {
    const scroller = document.scrollingElement ?? document.documentElement;
    return {
      rootFillsTheScreen: Math.round(document.getElementById('root')!.getBoundingClientRect().height) === window.innerHeight,
      pageCanScroll: scroller.scrollHeight > scroller.clientHeight || scroller.scrollWidth > scroller.clientWidth,
      scrolled: window.scrollX + window.scrollY + scroller.scrollTop + scroller.scrollLeft,
    };
  });

const FILLED_AND_STILL = { rootFillsTheScreen: true, pageCanScroll: false, scrolled: 0 };

test('without the dvh unit (Chrome 100 to 107) the app still fills the screen and does not scroll (8.4)', async ({ page }) => {
  const served = await serveStylesWithout(page, 'dvh', 'unknownunit');
  await page.goto('./' + GAME);
  expect(served.join('')).not.toContain('dvh');
  expect(await page.evaluate(() => CSS.supports('height: 100dvh'))).toBe(true); // the browser has it; the page was not given it
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
  await startAHand(page);
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
});

test('without overscroll-behavior (Safari 15) the page still cannot be dragged or scrolled (8.4, 9.5)', async ({ page }) => {
  const served = await serveStylesWithout(page, 'overscroll-behavior', '-unknown-property');
  await page.goto('./' + GAME);
  expect(served.join('')).not.toContain('overscroll-behavior');
  await startAHand(page);
  await page.mouse.move(160, 225);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
});
```

Run: `npm run build`, then `npx playwright test fallbacks`
Expected: PASS, 2 tests. To see the first one fail, take `height: 100%;` out of the `#root` rule in `src/ui/shell.css`, build and run again: `rootFillsTheScreen` is `false`. Put the line back and build.

The second test cannot be made to fail that way: on a screen whose content fits, nothing scrolls with or without the fallback. It shows only that nothing else leans on the property. The fallback itself, the fixed body with `overflow: hidden`, is pinned by plan 3's `e2e/phone.spec.ts`, which reads both from the body.

- [ ] **Step 9: Commit**

```bash
npm run format
npm run check
git add package.json package-lock.json vite.config.ts eslint.config.js .browserslistrc stylelint.config.js scripts/check-inline-es5.ts src/ui/*.css e2e/fallbacks.spec.ts
git commit -m "Check that the build keeps to the oldest supported browsers"
```

---

### Task 10: The old engines themselves

**Files:**
- Create: `old-browsers/package.json`, `old-browsers/package-lock.json`, `old-browsers/smoke.mjs`, `evaluation/old-browsers.md`

**Interfaces:**
- Consumes: the built site in `dist`. From plan 3's screens, by their `data-testid`: `game-over`, `carry-on`, `result-panel`, `bid-panel`, `declare-trump`, `handover-panel`, `decide-panel`, `centre`, `hand` (with `data-state="playable"` and `data-card` on its cards), `menu-button`, `version`; and the buttons "New game", "Carry on", "Bring partner along", "Play the hand", "Skip to result" and "Settings".
- Produces:
  - `old-browsers/`, a folder with its own `package.json` and lock file, holding release 1.19.2 of Playwright and nothing else. That is the last release that carried Chromium 100, and it carries WebKit 15.4. Nothing in it needs the main project's `node_modules`, and `smoke.mjs` uses only what Node 16 and npm 8 have, because plan 5 runs it inside the container image of that release.
  - `node smoke.mjs <folder of the built site>`, run inside `old-browsers/`. It serves the folder itself on port 4320 under `/pepper/`. On success it prints the five lines of Step 4 and exits 0. When an engine fails it prints `[<engine>] FAILED: <reason>`, ends with the line `FAILED`, and exits 1. With no folder, or a folder without `index.html`, it prints a usage line and exits 2.
  - `evaluation/old-browsers.md`, the record of every run. Plan 5 adds a row to its table.

Spec 11.1 item 9 allows this part to be skipped when the browsers cannot be obtained, as long as "the evaluation report says so". Where that is said is this plan's choice: `evaluation/old-browsers.md`, beside plan 2's report in the same folder. Plan 2's report is rewritten by a command, so a line added to it by hand would be lost.

- [ ] **Step 1: Make the folder**

```json
{
  "name": "pepper-old-browsers",
  "private": true,
  "type": "module",
  "description": "Loads the built app in Chromium 100 and WebKit 15.4, the engines of release 1.19.2 of Playwright.",
  "devDependencies": {
    "playwright": "1.19.2"
  }
}
```

Save that as `old-browsers/package.json`. Then, in `old-browsers/`, with the environment variable `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD` set to `1` (in PowerShell: `$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1'`):

Run: `npm install --save-dev --save-exact playwright@1.19.2`
Expected: `old-browsers/package-lock.json` is written. npm may warn that the package has an install script. That script is the browser download, which the variable switches off. The root `.gitignore` already covers `old-browsers/node_modules`.

- [ ] **Step 2: Write the script**

The old tool has no `getByRole` and no `getByTestId`, and cannot import plan 3's TypeScript helpers. So the script carries plan 3's scripted human again, in plain JavaScript with CSS selectors.

The block below is the whole file but for one function, `serve(folder)`, which goes straight above the line that calls it. It returns a promise of a server, made with Node's `http` module, that already listens on `localhost`, port `PORT`. Under `FOLDER` it answers by the file rules of Task 8, Step 1: `FOLDER` itself or a path ending in a slash gives the `index.html` there, a path that leaves the folder or names no file is a 404, and the content types are the same. Anything outside `FOLDER` is a 404. It has no redirect, no `failOn` and no caching header. It may use only what Node 16 has, which rules out `closeAllConnections()`. The imports it needs are already in the block.

```js
// old-browsers/smoke.mjs
// Loads the built app in the oldest supported browser engines, starts a game and plays a card in each
// (spec 11.1 item 9).
// Usage: node smoke.mjs <folder of the built site>
//
// It uses release 1.19.2 of Playwright as a library: the last release that carried Chromium 100, with WebKit 15.4.
// It is written for Node 16, the Node inside the container image of that release, and also runs on Node 26.
// It needs nothing from the project but the built site.
import { existsSync, readFileSync, statSync } from 'fs';
import { createServer } from 'http';
import { extname, join, normalize, resolve, sep } from 'path';
import playwright from 'playwright';

const ENGINES = { chromium: /^100\./, webkit: /^15\.4/ };
const PORT = 4320;
const FOLDER = '/pepper/';
const WAIT = { timeout: 30000 };

const site = process.argv[2] ? resolve(process.argv[2]) : '';
if (!site || !existsSync(join(site, 'index.html'))) {
  console.log('Usage: node smoke.mjs <folder of the built site>. Build the app first: npm run build');
  process.exit(2);
}

const server = await serve(site);
// A fixed first deal and no pauses (spec 8.2).
const address = 'http://localhost:' + PORT + FOLDER + '?seed=000102030405060708090a0b0c0d0e0f&pace=off';

// ---- The scripted human of e2e/helpers.ts, in plain JavaScript for the old tool. Keep the two in step. ----
const CENTRE = '[data-testid="centre"] ';
const HAND = '[data-testid="hand"] ';

/** Waits until the app wants something from the human, and says what. */
async function waiting(page) {
  const found = await page.waitForFunction(
    () => {
      const has = (selector) => document.querySelector(selector) !== null;
      if (has('[data-testid="game-over"]')) return 'over';
      if (has('[data-testid="carry-on"]')) return 'carry-on';
      if (has('[data-testid="result-panel"]')) return 'result';
      if (has('[data-testid="bid-panel"]')) return 'bid';
      if (has('[data-testid="declare-trump"]')) return 'declare';
      if (has('[data-testid="handover-panel"]')) return 'handover';
      if (has('[data-testid="decide-panel"]')) return 'decide';
      if (has('[data-testid="hand"] [data-state="playable"]')) return 'play';
      if (has('[data-testid="hand"] .btn')) return 'skip';
      return null;
    },
    null,
    WAIT,
  );
  return found.jsonValue();
}

/** Passes or bids lowest, names the first trump with partner, hands over a card, plays the hand, plays a card. */
async function humanStep(page) {
  const kind = await waiting(page);
  const tap = (selector) => page.locator(selector).first().click(WAIT);
  if (kind === 'carry-on') await tap(CENTRE + 'button:has-text("Carry on")');
  else if (kind === 'result' || kind === 'bid') await tap(CENTRE + 'button');
  else if (kind === 'declare') {
    await tap(CENTRE + 'button');
    await tap(CENTRE + 'button:has-text("Bring partner along")');
  } else if (kind === 'handover') {
    await tap(HAND + 'button');
    await tap(CENTRE + 'button');
  } else if (kind === 'decide') await tap(CENTRE + 'button:has-text("Play the hand")');
  else if (kind === 'play') await tap(HAND + '[data-state="playable"]');
  else if (kind === 'skip') {
    await tap(HAND + 'button:has-text("Skip to result")');
    await page.waitForSelector('[data-testid="result-panel"]', WAIT);
  }
  return kind;
}
// ---- end of the scripted human ----

const cardsInHand = (page) => page.locator(HAND + '[data-card]').count();

async function check(name) {
  let browser;
  try {
    browser = await playwright[name].launch();
    const version = browser.version();
    if (!ENGINES[name].test(version)) throw new Error('this is ' + name + ' ' + version + ', not the old engine');
    const context = await browser.newContext({ viewport: { width: 390, height: 700 } });
    let page = await context.newPage();
    await page.goto(address);

    // The gate in index.html tells Chrome 100 from Chrome 99 by one method, AbortSignal.prototype.throwIfAborted.
    // Released Chrome 100 has it. The Chromium 100 of this tool is an earlier build of 100 and does not.
    // So that build first shows what a too-old browser must see, and is then given the method and goes on.
    if (await page.evaluate(() => typeof AbortSignal.prototype.throwIfAborted !== 'function')) {
      await page.waitForFunction(() => getComputedStyle(document.getElementById('too-old')).display === 'block');
      const started = await page.evaluate(() => document.getElementById('root').childElementCount !== 0);
      if (started) throw new Error('the gate failed, but the app started all the same');
      console.log('[' + name + '] ' + version + ' is an early build without throwIfAborted: it showed the "too old" line');
      await context.addInitScript(() => {
        AbortSignal.prototype.throwIfAborted = function () {
          if (this.aborted) throw this.reason;
        };
      });
      await page.close();
      page = await context.newPage();
    }
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(address);
    await page.click('button:has-text("New game")', WAIT); // Home is on the screen: the app started

    // Bidding and whatever follows it, up to the first card the human may play.
    let steps = 0;
    while ((await waiting(page)) !== 'play') {
      if (++steps > 200) throw new Error('never reached the play of a card');
      await humanStep(page);
    }
    const before = await cardsInHand(page);
    await humanStep(page);
    await page.waitForFunction(
      ([selector, count]) => document.querySelectorAll(selector).length === count,
      [HAND + '[data-card]', before - 1],
      WAIT,
    );
    await waiting(page); // the computer players have answered: the app waits for the human again

    await page.click('[data-testid="menu-button"]', WAIT);
    await page.click('[role="dialog"] button:has-text("Settings")', WAIT);
    await page.waitForSelector('[data-testid="version"]', WAIT);
    const seen = await page.evaluate(() => ({
      tooOld: getComputedStyle(document.getElementById('too-old')).display !== 'none',
      fills: Math.round(document.getElementById('root').getBoundingClientRect().height) === window.innerHeight,
      scrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      fellBack: document.querySelector('[role="dialog"]').textContent.indexOf('simpler method') !== -1,
    }));
    if (seen.tooOld) throw new Error('the "too old" line is showing');
    if (!seen.fills || seen.scrolls) throw new Error('the app does not fill the screen, or the page scrolls');
    if (seen.fellBack) throw new Error('the computer players fell back to their simpler method: their worker did not run');
    if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
    console.log('[' + name + '] ' + version + ': started, a card played, the computer players answered from their worker, no errors');
    return true;
  } catch (error) {
    console.log('[' + name + '] FAILED: ' + ((error && error.stack) || error));
    return false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

let passed = true;
console.log('node ' + process.version + ' on ' + process.platform);
for (const name of Object.keys(ENGINES)) passed = (await check(name)) && passed;
server.close();
console.log(passed ? 'OK: the built app runs in Chromium 100 and WebKit 15.4' : 'FAILED');
process.exit(passed ? 0 : 1);
```

Spec 11.1 item 9 asks for the app loaded and a card played. The script also fails when the computer players fell back to their simpler method, because at the floor their worker should run. That extra is this plan's choice.

- [ ] **Step 3: Get the two old browsers onto this machine**

The old release's own installer (`npx playwright install`) fails without a word on Windows under Node 26: it stops while unpacking. So unpack the two archives by hand, into a folder outside the repository, and leave the empty marker file the tool looks for. In PowerShell:

```powershell
$browsers = "$env:LOCALAPPDATA\pepper-old-browsers"
New-Item -ItemType Directory -Force "$browsers\chromium-965416", "$browsers\webkit-1609"
Invoke-WebRequest https://cdn.playwright.dev/builds/chromium/965416/chromium-win64.zip -OutFile "$browsers\chromium.zip"
Invoke-WebRequest https://cdn.playwright.dev/builds/webkit/1609/webkit-win64.zip -OutFile "$browsers\webkit.zip"
tar -xf "$browsers\chromium.zip" -C "$browsers\chromium-965416"
tar -xf "$browsers\webkit.zip" -C "$browsers\webkit-1609"
New-Item -ItemType File "$browsers\chromium-965416\INSTALLATION_COMPLETE", "$browsers\webkit-1609\INSTALLATION_COMPLETE"
$env:PLAYWRIGHT_BROWSERS_PATH = $browsers
```

The two downloads are about 110 MB and 60 MB. On another system the same release has archives for macOS and for Ubuntu 18.04 and 20.04 only. If the browsers cannot be had there, skip Step 4 and say so in Step 5. Plan 5 also runs this script on GitHub, inside the container image the old release was made for.

- [ ] **Step 4: Run it**

Run: `npm run build` in the project folder. Then, in `old-browsers/`, in the shell where `PLAYWRIGHT_BROWSERS_PATH` is set: `node smoke.mjs ../dist`
Expected: these five lines (the first names your own Node and system), and exit code 0.

```
node v26.4.0 on win32
[chromium] 100.0.4863.0 is an early build without throwIfAborted: it showed the "too old" line
[chromium] 100.0.4863.0: started, a card played, the computer players answered from their worker, no errors
[webkit] 15.4: started, a card played, the computer players answered from their worker, no errors
OK: the built app runs in Chromium 100 and WebKit 15.4
```

The second line is expected, and is not a fault. The Chromium 100 in this release of the tool is an early build of 100. It lacks `AbortSignal.prototype.throwIfAborted`, the one feature by which the gate tells Chrome 100 from Chrome 99, and which released Chrome 100 has. So in that engine the script first sees the "too old" line with an empty page behind it, then supplies the method and plays.

A `FAILED` line for an engine that did start means the app does not run at the floor. Fix that before going on: it is what this task exists to find.

- [ ] **Step 5: Record the run**

Create `evaluation/old-browsers.md` with this content, and add one row to the table for the run you just made. For a run that could not be made, the row says what could not be obtained and why.

```markdown
# Oldest supported browsers: record of runs

Spec 11.1 item 9: the built app is loaded, and a card played, in Chromium 100 and WebKit 15.4. Those engines
exist only in release 1.19.2 of Playwright, which lives in `old-browsers/`, apart from the rest of the project.

To run it: build the app (`npm run build`), then in `old-browsers/` run `npm ci` and `node smoke.mjs ../dist`.
The last line it prints is the result. On GitHub the workflow "Oldest supported browsers" does the same inside
the container image of that release.

Add one row for every run, newest last. If the browsers cannot be obtained, add a row that says so and why:
the spec allows this part to be skipped as long as that is recorded here.

The Chromium 100 of that release is an early build of 100. It lacks one method that released Chrome 100 has
(`AbortSignal.prototype.throwIfAborted`), which is one of the five features the "too old" gate tests. So in
that engine the script first sees the "too old" line, as it should, then supplies the method and goes on.

| Date | Where it ran | Engines | Result |
|---|---|---|---|
```

A row looks like this: `| 2026-12-07 | Windows 11, Node 26, browsers unpacked by hand | Chromium 100.0.4863.0, WebKit 15.4 | Passed |`.

- [ ] **Step 6: Run everything this plan added**

Run: `npm run format`, then `npm run check`, then `npm run check:floor`, then `npm run e2e`
Expected: all four pass. `npm run check` ends with `Test Files 50 passed (50)` and `Tests 541 passed (541)`: the 480 in 45 files that plans 1 to 3 end with, and the 61 in 5 files of this plan, which changes no earlier test and removes none. `npm run e2e` builds, then runs every project. This plan's share is 43 tests: 25 in `folder`, 9 in `root`, 4 in `install` and 5 in `updates`. With plan 3's 42 the whole run ends with `85 passed`, in 12 files.

- [ ] **Step 7: Commit**

```bash
git add old-browsers/package.json old-browsers/package-lock.json old-browsers/smoke.mjs evaluation/old-browsers.md
git commit -m "Run the built app in Chromium 100 and WebKit 15.4 and record the result"
```

