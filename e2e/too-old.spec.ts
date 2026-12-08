// e2e/too-old.spec.ts
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

declare global {
  interface Window {
    __tooOld?: boolean;
    __appStarted?: boolean;
  }
}

const LINE =
  'This browser is too old to play Pepper. Please update it, or open this page in a current version of Chrome, Edge, Firefox or Safari.';

const state = (page: Page) =>
  page.evaluate(async () => ({
    tooOld: window.__tooOld === true,
    started: window.__appStarted === true,
    workers: 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  }));

async function expectTheLine(page: Page): Promise<void> {
  await expect(page.locator('#too-old')).toHaveText(LINE);
  await expect(page.locator('#too-old')).toBeInViewport();
  await expect(page.locator('#root')).toBeEmpty();
}

test('a current browser starts the app and never sees the line (3)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#too-old')).toBeHidden();
  expect(await state(page)).toMatchObject({ tooOld: false, started: true });
});

// Each entry takes away one feature the gate looks for, as a browser below the floor would lack it.
const withheld: Record<string, () => void> = {
  'Array.prototype.at': () => {
    delete (Array.prototype as { at?: unknown }).at;
  },
  'Object.hasOwn': () => {
    delete (Object as { hasOwn?: unknown }).hasOwn;
  },
  'Array.prototype.findLast': () => {
    delete (Array.prototype as { findLast?: unknown }).findLast;
  },
  structuredClone: () => {
    delete (globalThis as { structuredClone?: unknown }).structuredClone;
  },
  'AbortSignal.prototype.throwIfAborted': () => {
    delete (AbortSignal.prototype as { throwIfAborted?: unknown }).throwIfAborted;
  },
};

for (const [feature, withhold] of Object.entries(withheld)) {
  test(`without ${feature}: the "too old" line, an empty page behind it, and no service worker (3, 11.1 item 9)`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(withhold);
    await page.goto('./');
    await expectTheLine(page);
    await page.waitForLoadState('networkidle'); // time for a registration to show, if one were made
    expect(await state(page)).toEqual({ tooOld: true, started: false, workers: 0 });
    expect(errors).toEqual([]);
  });
}

// Plan 3's scan of every screen (its e2e/a11y.spec.ts) cannot reach this one. Same scan, same report.
test('no serious accessibility problem: the "too old" line (11.1 item 10)', async ({ page }) => {
  await page.addInitScript(withheld['AbortSignal.prototype.throwIfAborted']!);
  await page.goto('./');
  await expectTheLine(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

test('a script the browser cannot read gives the line, not a blank page (3)', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'const tooNew = ;' }),
  );
  await page.goto('./');
  await expectTheLine(page);
});

test('a foreign script that throws while the app downloads does not turn a current browser away (3)', async ({
  page,
}) => {
  let release = (): void => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/index-*.js', async (route) => {
    await held;
    await route.continue();
  });
  const gone = page.goto('./');
  // What an in-app browser, an extension or a shield may do: throw, and leave a promise rejected, from its own script.
  await page.waitForSelector('#too-old', { state: 'attached' });
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('foreign script');
    }, 0);
    void Promise.reject(new Error('foreign rejection'));
  });
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  release();
  await gone;
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#too-old')).toBeHidden();
  expect(await state(page)).toMatchObject({ tooOld: false, started: true });
});

test('a first screen that fails on something the gate does not test gives the line, not a blank page (3)', async ({
  page,
}) => {
  // React attaches the first screen to #root with appendChild. Here that one call fails.
  await page.addInitScript(() => {
    const appendChild = Node.prototype.appendChild;
    Node.prototype.appendChild = function <T extends Node>(this: Node, child: T): T {
      if (this instanceof Element && this.id === 'root') throw new Error('withheld');
      return appendChild.call(this, child) as T;
    };
  });
  await page.goto('./');
  await expectTheLine(page);
  await page.waitForLoadState('networkidle'); // time for a registration to show, if one were made
  expect(await state(page)).toEqual({ tooOld: true, started: false, workers: 0 });
});

test('a stylesheet that fails to load is not mistaken for an old browser', async ({ page }) => {
  await page.route('**/assets/*.css', (route) => route.abort());
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('#too-old')).toBeHidden();
});

test.describe('with JavaScript switched off', () => {
  test.use({ javaScriptEnabled: false });
  test('one plain line says so', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#no-js')).toBeInViewport();
    await expect(page.locator('#too-old')).toBeHidden();
  });
});

test('the built page still carries the gate ahead of the app, and a line for browsers without modules', async ({
  request,
}) => {
  const html = await (await request.get('./')).text();
  expect(html).toContain("typeof AbortSignal.prototype.throwIfAborted === 'function'");
  expect(html).toMatch(/<script nomodule>[\s\S]*?getElementById\('too-old'\)[\s\S]*?<\/script>/);
  expect(html).not.toContain('registerSW.js');
});
