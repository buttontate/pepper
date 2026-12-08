// e2e/steps.spec.ts
// The steps a fixed seed cannot promise, each from a prepared save (spec 11.1 item 5).
import { expect, test } from '@playwright/test';
import { forcedDealer, southDecides, southHandsOver } from '../src/app/states.ts';
import { humanStep, openWith } from './helpers.ts';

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
