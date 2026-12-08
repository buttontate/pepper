// e2e/game.spec.ts
import { expect, test } from '@playwright/test';
import { midTrick } from '../src/app/states.ts';
import { humanStep, openWith, playUntil, waiting, watch } from './helpers.ts';

const codes = (selector: string) =>
  `[...document.querySelectorAll('${selector}')].map((el) => el.getAttribute('data-card'))`;

test('plays a complete game through the real screen (11.1 item 5)', async ({ page, baseURL }) => {
  test.setTimeout(300_000);
  const problems = watch(page, baseURL!);
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByTestId('table')).toBeVisible();
  await playUntil(page, 'over');
  await expect(page.getByTestId('game-over')).toContainText('win the game');
  const scores = (await page.getByTestId('score-strip').innerText())
    .match(/-?\u2212?\d+/g)!
    .map((s) => Number(s.replace('\u2212', '-')));
  expect(Math.max(...scores)).toBeGreaterThanOrEqual(30);
  expect(scores[0]).not.toBe(scores[1]);
  // The computer players really ran in their worker, from this address (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  await expect(page.getByTestId('version')).toHaveText(/^Version \S+$/);
  expect(problems).toEqual([]);
});

test('reloads in the middle of a trick and carries on (11.1 item 5)', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await openWith(page, midTrick());
  await expect(page.getByTestId('centre')).toContainText("Us 0, Them 0. You bid 4 in spades. North's turn.");
  await expect(page.getByTestId('prompt')).toHaveText('Tap to carry on.');
  await humanStep(page);
  // West won trick 2 with the ace of diamonds and leads to trick 3; the human plays last.
  expect(await waiting(page)).toBe('play');
  const trick = await page.evaluate(codes('[data-testid="trick-area"] [data-card]'));
  const hand = await page.evaluate(codes('[data-testid="hand"] [data-card]'));
  expect(trick).toHaveLength(3);
  await page.reload();
  await expect(page.getByTestId('carry-on')).toBeVisible();
  await expect(page.getByTestId('prompt')).toHaveText('Tap to carry on.');
  expect(await page.evaluate(codes('[data-testid="hand"] [data-card]'))).toEqual(hand);
  await humanStep(page);
  expect(await page.evaluate(codes('[data-testid="trick-area"] [data-card]'))).toEqual(trick);
  await playUntil(page, 'result');
  await expect(page.getByTestId('result-panel')).toContainText('You bid 4 and took');
  expect(problems).toEqual([]);
});
