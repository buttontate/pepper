// e2e/home-note.spec.ts
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { NOTE_TEXT } from '../src/pwa/installNote.ts';
import { GAME, startAHand } from './pwa-kit.ts';

// Safari on an iPhone, as src/pwa/env.ts knows it: Safari's own user agent, navigator.standalone, and a touch screen.
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';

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

test('on the smallest phone the whole iPhone note can be scrolled into view, and the buttons keep their size (9.1)', async ({
  page,
}) => {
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
  const behind = await page.evaluate(() => [
    window.scrollY,
    document.documentElement.scrollTop,
    document.body.scrollTop,
    document.getElementById('root')!.scrollTop,
  ]);
  expect(behind).toEqual([0, 0, 0, 0]);
});

// Plan 3's scan of every screen (its e2e/a11y.spec.ts) sees Home without these notes. Same scan, same report.
test('no serious accessibility problem: Home with the offline line and the iPhone note (11.1 item 10)', async ({
  page,
}) => {
  await openTallestHome(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
