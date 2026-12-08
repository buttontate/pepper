// The deal of a new hand, shown at the table (6.3 step 1, 6.5): held still with the page's clock, seen in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { firstToSpeak } from '../src/app/states.ts';
import { openWith, waiting } from './helpers.ts';
import { expectCardsWhole, expectNoOverlap, expectNoScroll, expectTapTargets, SIZES } from './layout.ts';

const START = new Date('2026-12-08T12:00:00Z').getTime();
const SEEDED = './?seed=000102030405060708090a0b0c0d0e0f';

/** Opens Home at Normal speed on a clock of the page's own, and starts a new game. */
async function startAtNormal(page: Page): Promise<void> {
  await page.clock.install({ time: START });
  await page.goto(SEEDED);
  await page.getByRole('button', { name: 'New game' }).click();
}

/**
 * Stops the page's clock a moment into the deal, then waits for the page's own animations, which run on real time, to
 * finish. What is left is the deal's last picture: the pack and the cards in the air, the human's cards turned face up.
 */
async function holdDeal(page: Page): Promise<void> {
  await expect(page.getByTestId('deal-layer')).toBeVisible();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 50);
  await expect(page.getByTestId('deal-layer')).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished'));
  await expect(page.getByTestId('deal-layer')).toBeVisible();
}

test('a new game at Normal shows the deal, then the bidding goes on (6.3 step 1)', async ({ page }) => {
  await startAtNormal(page);
  await holdDeal(page);
  await expect(page.locator('[data-testid="deal-layer"] [data-flight]')).toHaveCount(24);
  await expect(page.getByTestId('prompt')).toHaveText(/ deals?\.$/);
  await page.clock.runFor(1500);
  await page.clock.resume();
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
  expect(['bid', 'play', 'declare', 'decide', 'handover']).toContain(await waiting(page));
});

test('the deal fits at every size (6.2, 11.1 item 8)', async ({ page }) => {
  await startAtNormal(page);
  await holdDeal(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished'));
    await expect(page.getByTestId('deal-layer')).toBeVisible();
    const label = `during the deal at ${width} by ${height}`;
    await expectNoScroll(page, label);
    await expectNoOverlap(page, label);
    await expectTapTargets(page, label);
    await expectCardsWhole(page, label);
  }
});

test('a tap on the table ends the deal at once, and the hand is the ordinary hand (6.3 step 1)', async ({ page }) => {
  await startAtNormal(page);
  await holdDeal(page);
  await expect(page.locator('[data-dealing]').first()).toBeAttached();
  await page.getByTestId('centre').click();
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
  const cards = page.getByTestId('hand').locator('.card');
  await expect(cards).toHaveCount(6);
  for (const card of await cards.all()) {
    await expect(card).toBeVisible();
    await expect(card.locator('.rank')).toBeVisible();
  }
});

test('the menu stays usable during the deal, and closing it does not bring the deal back (6.5)', async ({ page }) => {
  await startAtNormal(page);
  await holdDeal(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  const menu = page.getByRole('dialog');
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).toContainText('Settings');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('with reduced motion, no deal is shown (6.5)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startAtNormal(page);
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('on Fast, no deal is shown (6.5)', async ({ page }) => {
  await page.goto(SEEDED);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fast' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('a saved game opened at Normal shows no deal (6.5)', async ({ page }) => {
  await openWith(page, firstToSpeak(), '');
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
  await page.getByTestId('table').click({ position: { x: 5, y: 300 } });
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
});
