// The deal of a new hand, shown at the table (6.3 step 1, 6.5): held still with the page's clock, seen in a real browser.
import { expect, test, type Page } from '@playwright/test';
import { firstToSpeak, handScored } from '../src/app/states.ts';
import { liesOn, middleOf, openWith, stopClock, waiting } from './helpers.ts';
import {
  expectCardsWhole,
  expectHandFaces,
  expectNoOverlap,
  expectNoScroll,
  expectTapTargets,
  SIZES,
} from './layout.ts';

const START = new Date('2026-12-08T12:00:00Z').getTime();
/** East deals the first hand, so the human is first to call. */
const SEEDED = './?seed=000102030405060708090a0b0c0d0e0f';

/**
 * Opens Home on a clock of the page's own, stops the clock, and starts a new game at Normal speed. With the clock
 * stopped before the tap, a deal, once shown, lasts until the test moves the clock on, however slow the machine: one
 * that should not have been shown cannot end by itself before the test looks.
 */
async function startAtNormal(page: Page): Promise<void> {
  await page.clock.install({ time: START });
  await page.goto(SEEDED);
  await stopClock(page);
  await page.getByRole('button', { name: 'New game' }).click();
}

/**
 * Waits, while the stopped clock holds the deal, for the page's own animations, which run on real time, to finish.
 * What is left is the deal's last picture: the pack and the cards in the air, the human's cards turned face up.
 */
async function holdDeal(page: Page): Promise<void> {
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
    await expectHandFaces(page, label);
  }
});

test('the cover hides the new face in the hand until the cards turn over (6.3 step 1)', async ({ page }) => {
  await startAtNormal(page);
  await expect(page.getByTestId('deal-layer')).toBeVisible();
  // The deal's animations run on real time and, once finished, are gone: stop them all at their start, before any
  // card has turned, while the page's clock holds the deal.
  const held = await page.evaluate(() => {
    const all = document.getAnimations();
    for (const a of all) {
      a.pause();
      a.currentTime = 0;
    }
    return all.length;
  });
  expect(held).toBeGreaterThan(0);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const open = await page.evaluate(() => {
      const out: string[] = [];
      const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="hand"] .card[data-dealing]')];
      if (cards.length !== 6) out.push(`${cards.length} cards are dealing`);
      for (const card of cards) {
        const name = card.getAttribute('data-card') ?? '';
        const cover = getComputedStyle(card, '::after');
        if (cover.opacity !== '1' || cover.backgroundColor !== 'rgb(31, 42, 68)')
          out.push(`${name}: the cover is ${cover.opacity} of ${cover.backgroundColor}`);
        const suit = card.querySelector('.suit')!.getBoundingClientRect();
        const top = document.elementFromPoint((suit.left + suit.right) / 2, (suit.top + suit.bottom) / 2);
        if (top !== card) out.push(`${name}: the face lies above the cover`);
      }
      return out;
    });
    expect(open, `cover at ${width} by ${height}`).toEqual([]);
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

// The most natural way to skip the deal: a double tap at the middle of the table, where a bid button (the 5, in the Midnight layout) appears once it ends.
test('a double tap that skips the deal makes no call, and the call is then made as usual (6.3 step 1)', async ({
  page,
}) => {
  await startAtNormal(page);
  await expect(page.getByTestId('deal-layer')).toBeVisible();
  await expect(page.getByTestId('prompt')).toHaveText('East deals.');
  const at = await middleOf(page.getByTestId('centre'));
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.getByTestId('bid-panel')).toBeVisible();
  await expect(page.getByTestId('prompt')).toHaveText('Your call.');
  await expect(page.getByTestId('seat-0')).not.toContainText('bid');
  const five = page.getByTestId('bid-panel').getByRole('button', { name: '5', exact: true });
  expect(await liesOn(five, at), 'the second tap fell where "5" is').toBe(true);
  await page.clock.resume();
  await five.click();
  await expect(page.getByTestId('seat-0')).toContainText('bid 5');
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

// In the three tests below the clock is stopped before the tap that could deal, so a deal shown by mistake stays.
test('with reduced motion, no deal is shown (6.5)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startAtNormal(page);
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('on Fast, no deal is shown (6.5)', async ({ page }) => {
  await page.clock.install({ time: START });
  await page.goto(SEEDED);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fast' }).click();
  await page.keyboard.press('Escape');
  await stopClock(page);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('a saved game opened at Normal shows no deal (6.5)', async ({ page }) => {
  await page.clock.install({ time: START });
  await openWith(page, firstToSpeak(), '');
  await stopClock(page);
  await expect(page.getByTestId('hand').locator('.card')).toHaveCount(6);
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
  await page.getByTestId('table').click({ position: { x: 5, y: 300 } });
  await expect(page.getByTestId('prompt')).not.toHaveText('Tap to carry on.');
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});

test('"See result" at the end of the game shows the result at once, with no deal (6.3 step 1, 6.4)', async ({
  page,
}) => {
  await page.clock.install({ time: START });
  // South needs 4 to win the game at 27, and makes it.
  await openWith(page, handScored([27, 5]), '');
  await page.getByTestId('table').click({ position: { x: 5, y: 300 } });
  await expect(page.getByTestId('result-panel')).toBeVisible();
  await expect(page.getByTestId('centre')).not.toHaveAttribute('aria-disabled', /.*/);
  await stopClock(page);
  await page.getByRole('button', { name: 'See result' }).click();
  await expect(page.getByTestId('game-over')).toBeVisible();
  await expect(page.getByTestId('deal-layer')).toHaveCount(0);
  await expect(page.locator('[data-dealing]')).toHaveCount(0);
});
