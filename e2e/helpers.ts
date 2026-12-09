// e2e/helpers.ts
import type { Locator, Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';

/**
 * Puts a prepared game in storage before the app starts, then opens the app. Call it once per test. With `learn`, the
 * preferences turn Learn mode on as well; the saved game keeps its own rules.
 */
export async function openWith(
  page: Page,
  game: GameState,
  query = '?pace=off',
  options: { learn?: boolean } = {},
): Promise<void> {
  const prefs =
    options.learn === true
      ? JSON.stringify({ v: 1, settings: { lowestBid: 3, noTrumpLead: 'left' }, speed: 'normal', learn: true })
      : null;
  await page.addInitScript(
    ([key, value, prefsKey, prefsValue]: (string | null)[]) => {
      // Only on the first load, so that a reload finds what the app itself saved.
      if (sessionStorage.getItem('pepper-test:seeded') === null) {
        sessionStorage.setItem('pepper-test:seeded', '1');
        localStorage.setItem(key!, value!);
        if (prefsValue !== null && prefsValue !== undefined) localStorage.setItem(prefsKey!, prefsValue);
      }
    },
    ['pepper:save', JSON.stringify({ v: 1, game }), 'pepper:prefs', prefs],
  );
  await page.goto('./' + query);
}

/** Collects what spec 11.1 item 5 forbids: console errors, page errors, and requests outside the app's folder. */
export function watch(page: Page, baseURL: string) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL)) problems.push(`request outside the app's folder: ${request.url()}`);
  });
  return problems;
}

export type Waiting = 'over' | 'carry-on' | 'result' | 'bid' | 'declare' | 'handover' | 'decide' | 'play' | 'skip';

/** Waits until the app wants something from the human, and says what. */
export async function waiting(page: Page): Promise<Waiting> {
  const found = await page.waitForFunction(() => {
    const has = (selector: string) => document.querySelector(selector) !== null;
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
  });
  return (await found.jsonValue()) as Waiting;
}

/**
 * The scripted human: passes when it may and otherwise makes the lowest bid, names the first trump, brings
 * its partner along, hands over its first card, always plays the hand, and plays its first playable card.
 */
export async function humanStep(page: Page): Promise<Waiting> {
  const kind = await waiting(page);
  const centre = page.getByTestId('centre');
  const hand = page.getByTestId('hand');
  if (kind === 'carry-on') await centre.getByRole('button', { name: 'Carry on' }).click();
  else if (kind === 'result') await centre.getByRole('button').click();
  else if (kind === 'bid') await centre.getByRole('button').first().click();
  else if (kind === 'declare') {
    await centre.getByRole('button').first().click();
    await centre.getByRole('button', { name: 'Bring partner along' }).click();
  } else if (kind === 'handover') {
    await hand.getByRole('button').first().click();
    await centre.getByRole('button').click();
  } else if (kind === 'decide') await centre.getByRole('button', { name: /^Play the hand/ }).click();
  else if (kind === 'play') await hand.locator('[data-state="playable"]').first().click();
  else if (kind === 'skip') await skipToResult(page);
  return kind;
}

/**
 * Taps "Skip to result" and waits for the result. The computer players may finish the hand, and take the button with
 * it, between `waiting` seeing the button and the tap landing: the hand is then over, and there is nothing to skip.
 * A tap that fails while no result shows still fails the test.
 */
export async function skipToResult(page: Page): Promise<void> {
  const result = page.getByTestId('result-panel');
  try {
    // Ample for a button that is there; it bounds the wait for one that has gone.
    await page.getByTestId('hand').getByRole('button', { name: 'Skip to result' }).click({ timeout: 2_000 });
  } catch (error) {
    if (!(await result.isVisible())) throw error;
  }
  await result.waitFor();
}

/** Plays on until `stop` is what the app is waiting for. */
export async function playUntil(page: Page, stop: Waiting, limit = 3000): Promise<void> {
  for (let i = 0; i < limit; i++) {
    if ((await waiting(page)) === stop) return;
    await humanStep(page);
  }
  throw new Error(`Never reached "${stop}".`);
}

/**
 * Stops the page's clock, which the test has installed: from here no timer of the app's fires until the test moves
 * the clock on, so that what the app shows stays as it is however slow the machine.
 */
export async function stopClock(page: Page): Promise<void> {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 50);
}

type Point = { x: number; y: number };

/** The middle of what the locator finds, in the page's pixels. */
export async function middleOf(locator: Locator): Promise<Point> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Whether the point lies on what the locator finds. */
export async function liesOn(locator: Locator, { x, y }: Point): Promise<boolean> {
  const box = await locator.boundingBox();
  return box !== null && x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}
