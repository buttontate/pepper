// e2e/updates.spec.ts
// Runs only in the "updates" project. These tests make two builds of the app that differ only in their version,
// and serve them from a server of their own that behaves like GitHub Pages, on port 4319.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type Page, test } from '@playwright/test';
import { humanStep, playUntil, waiting } from './helpers.ts';
import {
  builtFiles,
  cachedFiles,
  comeBackToTheFront,
  controlled,
  expectVersion,
  GAME,
  playACard,
  savedText,
  startAHand,
  updateWaiting,
} from './pwa-kit.ts';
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
test.afterAll(() => {
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
test.beforeEach(async () => {
  server = await startServer({ dir: built(OLD), port: 4319, base: '/pepper/' });
});
test.afterEach(async () => {
  await server.close();
});

test('an app that was fully closed starts on the new version with the hand intact (9.3, 11.1 item 7)', async ({
  baseURL,
}) => {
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

test('an app left open in the middle of a hand keeps the old version until the hand ends, then runs the new one and asks nothing (9.3, 11.1 item 7)', async ({
  page,
}) => {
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

test('a switch made at Home comes back to Home, never into the middle of a hand, and asks nothing (9.3)', async ({
  page,
}) => {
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
        if (document.querySelector('[data-testid="table"]'))
          sessionStorage.setItem('pepper-test:table-after-tap', 'yes');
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
  const seen = await page.evaluate(() => [
    sessionStorage.getItem('pepper-test:tapped'),
    sessionStorage.getItem('pepper-test:table-after-tap'),
  ]);
  expect(seen).toEqual(['yes', null]); // the tap was made, and it did not put the player in the hand before the reload
  expect(await savedText(page)).toBe(saved);

  await page.waitForTimeout(LONGER_THAN_A_SWITCH);
  expect(loads.count).toBe(2); // one reload: Home shown again on the way in did not start another switch
  expect(await updateWaiting(page)).toBe(false);

  await page.getByRole('button', { name: 'Continue game' }).click();
  expect(await waiting(page)).toBe('play'); // straight back in the hand: no "Tap to carry on"
  await playACard(page);
});

test('two tabs: when one switches at its safe point, the other is not reloaded in the middle of its hand (9.3)', async ({
  context,
  page,
}) => {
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

test('a first visit that loses its connection half way never says ready, and the next visit finishes the job (9.2)', async ({
  page,
}) => {
  server.failOn(['pwa-512x512.png']); // a file that only the service worker asks for
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible(); // the app itself is up
  await expect.poll(() => server.failed.length).toBeGreaterThan(0);
  // The browser throws away a worker whose first install failed.
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()) === undefined))
    .toBe(true);
  await expect(page.getByTestId('home-notes')).not.toContainText('Ready to play offline');

  server.failOn([]); // the connection is back
  await page.reload();
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  await controlled(page);
  expect(await cachedFiles(page)).toEqual(builtFiles(built(OLD)));
});
