// e2e/phone.spec.ts
// Phone details (spec 9.5) and a device that refuses storage (spec 8.2).
import { expect, test } from '@playwright/test';
import { midTrick } from '../src/app/states.ts';
import { humanStep, openWith, watch } from './helpers.ts';

test('the back gesture closes a panel, then returns Home, and discards nothing (9.5)', async ({ page }) => {
  await openWith(page, midTrick());
  await humanStep(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('table')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Continue game' })).toBeVisible();
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue game' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('pepper:save'))).toContain('"v":1');
  await page.getByRole('button', { name: 'Continue game' }).click();
  await expect(page.getByTestId('table')).toBeVisible();
});

test('the page cannot scroll, bounce or zoom on a double tap, and respects the notch (9.5)', async ({ page }) => {
  await page.goto('./');
  const style = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return {
      position: body.position,
      overflow: body.overflow,
      overscroll: body.overscrollBehaviorY,
      touchAction: body.touchAction,
      viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
    };
  });
  expect(style).toEqual({
    position: 'fixed',
    overflow: 'hidden',
    overscroll: 'none',
    touchAction: 'manipulation',
    viewport: 'width=device-width, initial-scale=1.0, viewport-fit=cover',
  });
});

test('cards do not animate for people who ask for reduced motion (6.5)', async ({ page }) => {
  await openWith(page, midTrick());
  const duration = () =>
    page
      .getByTestId('hand')
      .locator('[data-card]')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await duration()).toBe('0.12s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await duration()).toBe('0s');
});

test('a device that refuses storage still plays, and Home says so (8.2)', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
  });
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await expect(page.getByText('Games cannot be saved on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  for (let i = 0; i < 12; i++) await humanStep(page);
  await expect(page.getByTestId('table')).toBeVisible();
  expect(problems).toEqual([]);
});
