// A browser that does not know a CSS feature drops every declaration that uses it. These tests do the same to the
// built stylesheet on its way to a current browser, and then look at the written fallback doing its work.
import { expect, type Page, test } from '@playwright/test';
import { GAME, startAHand } from './pwa-kit.ts';

test.use({ viewport: { width: 320, height: 450 }, serviceWorkers: 'block' });

/** Serves the app's stylesheet with one piece of text replaced, and returns what was served. */
async function serveStylesWithout(page: Page, feature: string, replacement: string): Promise<string[]> {
  const served: string[] = [];
  await page.route('**/assets/*.css', async (route) => {
    const response = await route.fetch();
    const css = (await response.text()).replaceAll(feature, replacement);
    served.push(css);
    await route.fulfill({ response, body: css });
  });
  return served;
}

const shell = (page: Page) =>
  page.evaluate(() => {
    const scroller = document.scrollingElement ?? document.documentElement;
    return {
      rootFillsTheScreen:
        Math.round(document.getElementById('root')!.getBoundingClientRect().height) === window.innerHeight,
      pageCanScroll: scroller.scrollHeight > scroller.clientHeight || scroller.scrollWidth > scroller.clientWidth,
      scrolled: window.scrollX + window.scrollY + scroller.scrollTop + scroller.scrollLeft,
    };
  });

const FILLED_AND_STILL = { rootFillsTheScreen: true, pageCanScroll: false, scrolled: 0 };

test('without the dvh unit (Chrome 100 to 107) the app still fills the screen and does not scroll (8.4)', async ({
  page,
}) => {
  const served = await serveStylesWithout(page, 'dvh', 'unknownunit');
  await page.goto('./' + GAME);
  expect(served.join('')).not.toContain('dvh');
  expect(await page.evaluate(() => CSS.supports('height: 100dvh'))).toBe(true); // the browser has it; the page was not given it
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
  await startAHand(page);
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
});

test('without overscroll-behavior (Safari 15) the page still cannot be dragged or scrolled (8.4, 9.5)', async ({
  page,
}) => {
  const served = await serveStylesWithout(page, 'overscroll-behavior', '-unknown-property');
  await page.goto('./' + GAME);
  expect(served.join('')).not.toContain('overscroll-behavior');
  await startAHand(page);
  await page.mouse.move(160, 225);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  expect(await shell(page)).toEqual(FILLED_AND_STILL);
});
