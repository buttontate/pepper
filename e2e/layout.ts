// The three assertions of spec 11.1 item 8.
import { expect, type Page } from '@playwright/test';

const TAPPABLE = 'button, a[href], input, select, textarea, [role="button"]';

/** Spec 11.1 item 8, first assertion: nothing scrolls in either direction, and nothing is pushed off the screen. */
export async function expectNoScroll(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const out: string[] = [];
    const root = document.documentElement;
    window.scrollTo(40, 40);
    if (window.scrollX !== 0 || window.scrollY !== 0)
      out.push(`the page scrolled to ${window.scrollX}, ${window.scrollY}`);
    if (root.scrollWidth > root.clientWidth) out.push(`page is ${root.scrollWidth} wide in ${root.clientWidth}`);
    if (root.scrollHeight > root.clientHeight) out.push(`page is ${root.scrollHeight} high in ${root.clientHeight}`);
    for (const el of document.querySelectorAll(`[data-testid="table"], [data-region], ${tappable}`)) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const name = el.getAttribute('data-testid') ?? el.getAttribute('data-region') ?? el.textContent ?? '';
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        out.push(`${name} holds more than it shows`);
      if (box.left < -0.5 || box.top < -0.5 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) {
        out.push(`${name} is partly off the screen`);
      }
    }
    return out;
  }, TAPPABLE);
  expect(problems, `scrolling ${label}`).toEqual([]);
}

/**
 * Spec 11.1 item 8, second assertion: the score strip, seat labels, trick area, trump line, hand, prompt and
 * buttons do not intersect one another. A button may only touch the region it sits in.
 */
export async function expectNoOverlap(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const shown = (el: Element) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
    const name = (el: Element) =>
      el.getAttribute('data-testid') ??
      el.getAttribute('data-card') ??
      el.getAttribute('data-region') ??
      (el.textContent ?? '').slice(0, 30);
    const cross = (a: Element, b: Element) => {
      const p = a.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      return p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5;
    };
    const regions = [...document.querySelectorAll('[data-region]')].filter(shown);
    const buttons = [...document.querySelectorAll(tappable)].filter(shown);
    const out: string[] = [];
    regions.forEach((a, i) => {
      for (const b of regions.slice(i + 1)) if (cross(a, b)) out.push(`${name(a)} and ${name(b)}`);
    });
    buttons.forEach((a, i) => {
      for (const b of buttons.slice(i + 1)) if (cross(a, b)) out.push(`${name(a)} and ${name(b)}`);
      for (const region of regions)
        if (!region.contains(a) && cross(a, region)) out.push(`${name(a)} and ${name(region)}`);
    });
    return out;
  }, TAPPABLE);
  expect(problems, `overlapping ${label}`).toEqual([]);
}

/** Spec 11.1 item 8, third assertion: every tappable item is at least 44 by 44 and uncovered. */
export async function expectTapTargets(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate((tappable) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll(tappable)) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const name =
        el.getAttribute('data-testid') ?? el.getAttribute('data-card') ?? (el.textContent ?? '').slice(0, 30);
      if (box.width < 43.5 || box.height < 43.5)
        out.push(`${name} is ${Math.round(box.width)} by ${Math.round(box.height)}`);
      const points = [
        [box.left + box.width / 2, box.top + box.height / 2],
        [box.left + 3, box.top + 3],
        [box.right - 3, box.top + 3],
        [box.left + 3, box.bottom - 3],
        [box.right - 3, box.bottom - 3],
      ];
      for (const [x, y] of points) {
        const top = document.elementFromPoint(x!, y!);
        if (top === null || !(el === top || el.contains(top))) {
          out.push(`${name} is covered at ${Math.round(x!)}, ${Math.round(y!)}`);
          break;
        }
      }
    }
    return out;
  }, TAPPABLE);
  expect(problems, `tap targets ${label}`).toEqual([]);
}
