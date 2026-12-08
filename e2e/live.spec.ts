// e2e/live.spec.ts
// The check of the public address (spec 11.1 item 13). It runs only when LIVE_URL is set: see playwright.config.ts.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { playUntil, watch } from './helpers.ts';

/** The version this working folder would release. `npx playwright test` runs from the project's folder. */
const released = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

test('the address serves the version just released (10, 11.1 item 13)', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('version')).toHaveText(`Version ${released}`);
});

test('a whole game plays at the address, with no error and no request outside its folder (11.1 items 5 and 13)', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(300_000); // as plan 3's whole-game test: the real computer players' pace is measured by plan 2
  const problems = watch(page, baseURL!);
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await page.getByRole('button', { name: 'New game' }).click();
  await playUntil(page, 'over');
  await expect(page.getByTestId('game-over')).toContainText('win the game');
  // The computer players ran in their worker, loaded from this address (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  expect(problems).toEqual([]);
});

test('the address gets ready for offline play, then starts and plays a hand with the network off (9.2)', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await page.goto('./?pace=off');
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline', { timeout: 60_000 });
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await playUntil(page, 'result');
  // The computer players' worker came from the stored copy too: they did not fall back to the simpler method (7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
});

test('the address typed without its final slash still opens the app (10)', async ({ page, baseURL }) => {
  test.skip(
    !new URL(baseURL!).hostname.endsWith('.github.io'),
    'GitHub Pages adds the slash. The local preview server does not.',
  );
  await page.goto(baseURL!.replace(/\/$/, ''));
  expect(page.url()).toBe(baseURL);
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
});
