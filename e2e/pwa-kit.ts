// What this plan's browser tests share. They play through plan 3's scripted human (e2e/helpers.ts) and treat the
// saved game as text, so nothing here needs to know its shape.
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { humanStep, playUntil } from './helpers.ts';

/** A fixed first deal and no pauses (spec 8.2). Added to the app's address. */
export const GAME = '?seed=000102030405060708090a0b0c0d0e0f&pace=off';

/** The saved game exactly as the app stored it, or null when there is none. */
export const savedText = (page: Page): Promise<string | null> =>
  page.evaluate(() => localStorage.getItem('pepper:save'));

/** Plays on until it is the human's turn to play a card, plays one, and waits until that has been saved. */
export async function playACard(page: Page): Promise<void> {
  await playUntil(page, 'play');
  const before = await savedText(page);
  await humanStep(page);
  await expect.poll(() => savedText(page)).not.toBe(before);
}

/** From Home: starts a new game, plays one card, and stops at the human's next turn, where nothing moves by itself. */
export async function startAHand(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New game' }).click();
  await playACard(page);
  await playUntil(page, 'play');
}

/** Resolves once a service worker controls the page. */
export async function controlled(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** Waits until the page is running this version and has finished loading. main.tsx stamps the version on <html>. */
export async function expectVersion(page: Page, version: string): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-app-version', version);
  await page.waitForLoadState('load');
}

/**
 * "The player switches away and comes back." A page under Playwright never becomes hidden, so the state and the
 * event are set by hand. The app's own listener, and everything it then does, are real.
 */
export async function comeBackToTheFront(page: Page): Promise<void> {
  await page.evaluate(() => {
    const set = (state: DocumentVisibilityState): void => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    set('hidden');
    set('visible');
  });
}

/** Every file in Cache Storage, as a path inside the app's folder, sorted. */
export function cachedFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const folder = new URL('./', location.href).pathname;
    const files: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys())
        files.push(new URL(request.url).pathname.slice(folder.length));
    }
    return files.sort();
  });
}

/** True once a newer version has been downloaded and is waiting. */
export function updateWaiting(page: Page): Promise<boolean> {
  return page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
}

/** Every file of a build except the service worker and its library, which the browser keeps by itself. Sorted. */
export function builtFiles(dir = 'dist'): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => file !== 'sw.js' && !/^workbox-[\w-]+\.js$/.test(file))
    .sort();
}
