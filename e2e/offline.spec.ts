import { expect, test } from '@playwright/test';
import { waiting, watch } from './helpers.ts';
import { builtFiles, cachedFiles, controlled, GAME, playACard, savedText, startAHand } from './pwa-kit.ts';

test('the service worker controls the page and has stored every file of the build (9.2, 11.1 item 6)', async ({
  page,
  baseURL,
}) => {
  await page.goto('./');
  await controlled(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(`${baseURL}sw.js`);
  // The cache carries this app's own name and folder: all of an account's sites share one origin (8.2).
  expect(await page.evaluate(() => caches.keys())).toEqual([`pepper-precache-v2-${baseURL}`]);
  const built = builtFiles();
  expect(built).toContain('index.html');
  expect(built).toContain('manifest.webmanifest');
  // Every file: so the computer players' worker and every icon are stored, whatever they are called.
  expect(await cachedFiles(page)).toEqual(built);
});

test('"Ready to play offline" shows on Home, and by then every file is stored (9.2)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  expect(await cachedFiles(page)).toEqual(builtFiles());
});

test('once ready, a reload with the network off still starts the app and it still plays (9.2, 11.1 item 5)', async ({
  page,
  context,
  baseURL,
}) => {
  // Console errors, page errors, and requests outside the app's folder: all three, from the first load on.
  const problems = watch(page, baseURL!);
  await page.goto('./' + GAME);
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');

  await context.setOffline(true);
  const notFromTheWorker: string[] = [];
  page.on('response', (response) => {
    if (!response.fromServiceWorker()) notFromTheWorker.push(response.url());
  });
  page.on('requestfailed', (request) => notFromTheWorker.push(`failed: ${request.url()}`));
  await page.reload();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await startAHand(page); // a card is played, and the computer players have answered
  // They ran in their own worker, whose file came from the stored copy: the app did not fall back (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('version')).toBeVisible();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  expect(notFromTheWorker).toEqual([]);
  expect(problems).toEqual([]);
});

test.describe('the control: service workers blocked', () => {
  test.use({ serviceWorkers: 'block' });

  test('the app still plays with a connection, never says ready, and the same reload fails without one', async ({
    page,
    context,
  }) => {
    await page.goto('./' + GAME);
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('home-notes')).not.toContainText('Ready to play offline');
    await startAHand(page);
    await context.setOffline(true);
    const outcome = await page.reload().then(
      () => 'reloaded',
      () => 'failed',
    );
    expect(outcome).toBe('failed');
  });
});

test('starting a game asks the browser for persistent storage, and not before (9.4)', async ({ page }) => {
  await page.addInitScript(() => {
    const persist = navigator.storage.persist.bind(navigator.storage);
    navigator.storage.persist = () => {
      document.documentElement.dataset.persistAsked = 'yes';
      return persist();
    };
  });
  await page.goto('./' + GAME);
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-persist-asked', 'yes');
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-persist-asked', 'yes');
});

test("nothing is asked of any address outside the app's own folder (9.6, 11.1 item 5)", async ({
  page,
  context,
  baseURL,
}) => {
  const asked: string[] = [];
  context.on('request', (request) => asked.push(request.url()));
  await page.goto('./' + GAME);
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline');
  await startAHand(page);
  await page.reload();
  await playACard(page);
  expect(asked.length).toBeGreaterThan(builtFiles().length); // the listener saw the page's requests and the worker's
  expect(asked.filter((url) => !url.startsWith(baseURL!))).toEqual([]);
});

test('a device that dropped the offline files keeps the saved game, and stores the files again (9.2)', async ({
  page,
}) => {
  await page.goto('./' + GAME);
  await controlled(page);
  await startAHand(page);
  const saved = await savedText(page);
  expect(saved).not.toBeNull();

  // What a device does to an app left unopened for weeks: the offline copy goes, the saved game stays.
  await page.evaluate(async () => {
    for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
    for (const name of await caches.keys()) await caches.delete(name);
  });
  expect(await cachedFiles(page)).toEqual([]);

  await page.reload(); // with a connection: the app loads from the network
  expect(await waiting(page)).toBe('carry-on'); // the app opened on the saved game
  expect(await savedText(page)).toBe(saved);
  await controlled(page);
  expect(await cachedFiles(page)).toEqual(builtFiles());
  await playACard(page); // and the game goes on
});
