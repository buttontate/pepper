// e2e/steps.spec.ts
// The steps a fixed seed cannot promise, each from a prepared save (spec 11.1 item 5).
import { expect, test } from '@playwright/test';
import {
  firstToSpeak,
  forcedDealer,
  southDecides,
  southHandsOver,
  southMustFollow,
  southSitsOut,
} from '../src/app/states.ts';
import { humanStep, liesOn, middleOf, openWith, skipToResult } from './helpers.ts';

test('the human bids, takes a card, and the card from North arrives marked', async ({ page }) => {
  await openWith(page, forcedDealer());
  await humanStep(page);
  const centre = page.getByTestId('centre');
  await centre.getByRole('button', { name: '4', exact: true }).click();
  await centre.getByRole('button', { name: /^Spades/ }).click();
  await centre.getByRole('button', { name: /^Take a card/ }).click();
  await page.getByRole('button', { name: '9 of diamonds' }).click();
  await centre.getByRole('button', { name: 'Discard 9 of diamonds' }).click();
  await expect(page.getByTestId('hand').getByRole('button', { name: /, from North$/ })).toHaveCount(1);
  await expect(page.getByTestId('hand').locator('[data-card]')).toHaveCount(6);
  await expect(page.getByTestId('seat-2')).toContainText('sitting out');
  await expect(page.getByTestId('seat-0')).toContainText('bid 4');
});

test('the human lets them have it, and the hand is scored without being played', async ({ page }) => {
  await openWith(page, southDecides(4, [14, 23]));
  await humanStep(page);
  await page.getByRole('button', { name: /^Let them have it: Them \+4, to 27\. Us no change\.$/ }).click();
  const result = page.getByTestId('result-panel');
  await expect(result).toContainText('West bid 4: +4');
  await expect(result).toContainText('have it: no change');
  await expect(result).toContainText('Us 14 · Them 27');
});

test('the human hands a card over, sits out, and skips to the result', async ({ page }) => {
  // At the normal pace, so that the hand is still going when the human asks to skip.
  await openWith(page, southHandsOver(), '');
  await humanStep(page);
  await page.getByRole('button', { name: 'Jack of spades' }).click();
  await page.getByRole('button', { name: 'Hand over jack of spades' }).click();
  await expect(page.getByTestId('seat-0')).toContainText('sitting out');
  await page.getByRole('button', { name: 'Skip to result' }).click();
  await expect(page.getByTestId('result-panel')).toContainText('North bid 3');
});

// A double tap at the middle of the table: the first tap lands on "Carry on", and the second where a bid button then appears (the 5, in the Midnight layout).
test('a double tap that carries a game on makes no call, and the call is then made as usual (6.5)', async ({
  page,
}) => {
  await openWith(page, firstToSpeak());
  const carryOn = page.getByTestId('carry-on').getByRole('button', { name: 'Carry on' });
  const at = await middleOf(page.getByTestId('centre'));
  expect(await liesOn(carryOn, at), 'the first tap falls on "Carry on"').toBe(true);
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('bid-panel')).toBeVisible();
  await expect(page.getByTestId('prompt')).toHaveText('Your call.');
  await expect(page.getByTestId('seat-0')).not.toContainText('bid');
  const five = page.getByTestId('bid-panel').getByRole('button', { name: '5', exact: true });
  expect(await liesOn(five, at), 'the second tap fell where "5" is').toBe(true);
  await five.click();
  await expect(page.getByTestId('seat-0')).toContainText('bid 5');
});

// At pace=off the computer players finish a hand the human sits out within a moment, and may do so between the
// scripted human seeing "Skip to result" and its tap landing. Here the hand is over before the tap is tried.
test('the scripted human carries on when the hand ends before its tap on "Skip to result" lands (11.1 item 5)', async ({
  page,
}) => {
  await openWith(page, southSitsOut());
  await humanStep(page); // "Carry on": the computer players play the hand out
  await expect(page.getByTestId('result-panel')).toBeVisible();
  await skipToResult(page);
  await expect(page.getByTestId('result-panel')).toBeVisible();
});

test('the scripted human fails when it cannot tap "Skip to result" and the hand goes on (11.1 item 5)', async ({
  page,
}) => {
  await openWith(page, southMustFollow());
  await humanStep(page); // "Carry on": the hand waits for the human's card, and there is nothing to skip
  await expect(skipToResult(page)).rejects.toThrow('Skip to result');
});
