// The three assertions of spec 11.1 item 8, and the shape of the cards (6.6).
import { expect, type Page } from '@playwright/test';

/** The seven sizes of spec 11.1 item 8: upright phones, phones on their side, a tablet and a desktop. */
export const SIZES = [
  [320, 450],
  [375, 550],
  [430, 740], // upright
  [667, 330],
  [844, 340], // on its side
  [768, 1024],
  [1280, 800],
] as const;

const TAPPABLE = 'button, a[href], input, select, textarea, [role="button"]';

/**
 * Spec 11.1 item 8, first assertion: nothing scrolls in either direction, and nothing is pushed off the screen. Nor
 * does anything hold more than it shows, to a pixel: no region, and no button whose words run past its edge.
 */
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

/**
 * Spec 6.6 (the owner, 2026-12-08): every card shown, in the hand and in the trick, is 5 wide to 7 high and holds all
 * its words, and no card covers another. The ratio may be off by 0.05 for rounding; a word may stand out of its card,
 * and two cards may meet, by half a pixel.
 */
export async function expectCardsWhole(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const cards = [...document.querySelectorAll('[data-testid="hand"] .card, [data-testid="trick-area"] .card')].filter(
      (card) => card.getBoundingClientRect().width > 0 && getComputedStyle(card).visibility !== 'hidden',
    );
    const name = (card: Element) => card.getAttribute('data-card') ?? '';
    cards.forEach((card, i) => {
      const box = card.getBoundingClientRect();
      const ratio = box.width / box.height;
      if (ratio < 0.664 || ratio > 0.764)
        out.push(`${name(card)} is ${Math.round(box.width)} by ${Math.round(box.height)}`);
      for (const word of card.querySelectorAll('.rank, .suit, .bower, .tag, .from-north, .learn-mark')) {
        const w = word.getBoundingClientRect();
        if (
          w.left < box.left - 0.5 ||
          w.top < box.top - 0.5 ||
          w.right > box.right + 0.5 ||
          w.bottom > box.bottom + 0.5
        )
          out.push(`${name(card)}: "${word.textContent ?? ''}" leaves the card`);
      }
      for (const other of cards.slice(i + 1)) {
        const o = other.getBoundingClientRect();
        if (
          box.left < o.right - 0.5 &&
          o.left < box.right - 0.5 &&
          box.top < o.bottom - 0.5 &&
          o.top < box.bottom - 0.5
        )
          out.push(`${name(card)} and ${name(other)} overlap`);
      }
    });
    return out;
  });
  expect(problems, `cards ${label}`).toEqual([]);
}

/**
 * Every card in the hand shows its rank above a larger suit set in the middle of the card, and no bower word (6.2, the
 * owner, 2026-12-08): the rank's box ends where the suit's begins (to half a pixel), the suit's type is at least 1.3
 * times the rank's, the suit's centre lies between 35% and 70% of the card's height, the mark of a card from North
 * and Learn mode's mark are below the suit (Learn mode 5.2), and the suit's colour is 4.5 to 1 or more on the card's
 * face, dimmed or not. A trump's face is yellow and any other card's is neutral.
 */
export async function expectHandFaces(page: Page, label = ''): Promise<void> {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const cards = [...document.querySelectorAll('[data-testid="hand"] .card')].filter(
      (card) => card.getBoundingClientRect().width > 0 && getComputedStyle(card).visibility !== 'hidden',
    );
    for (const card of cards) {
      const name = card.getAttribute('data-card') ?? '';
      const rank = card.querySelector('.rank');
      const suit = card.querySelector('.suit');
      if (card.querySelector('.bower') !== null) out.push(`${name} shows a bower word`);
      if (rank === null || suit === null) {
        out.push(`${name} has no rank or no suit`);
        continue;
      }
      const box = card.getBoundingClientRect();
      const r = rank.getBoundingClientRect();
      const s = suit.getBoundingClientRect();
      if (r.bottom > s.top + 0.5) out.push(`${name}: the rank is not above the suit`);
      const rankSize = parseFloat(getComputedStyle(rank).fontSize);
      const suitSize = parseFloat(getComputedStyle(suit).fontSize);
      if (suitSize < rankSize * 1.3)
        out.push(`${name}: the suit (${suitSize}px) is not larger than the rank (${rankSize}px)`);
      const north = card.querySelector('.from-north');
      if (north !== null && north.getBoundingClientRect().top < s.bottom - 0.5)
        out.push(`${name}: the mark of a card from North is over the suit`);
      const learn = card.querySelector('.learn-mark');
      if (learn !== null && learn.getBoundingClientRect().top < s.bottom - 0.5)
        out.push(`${name}: the Learn mode mark is over the suit`);
      // The suit's colour on the card's face, dimmed or not, to 4.5 to 1 (6.7).
      const rgb = (css: string) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const light = (css: string) => {
        const [r, g, b] = rgb(css).map((v) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
      };
      const a = light(getComputedStyle(suit).color);
      const b = light(getComputedStyle(card).backgroundColor);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (contrast < 4.5) out.push(`${name}: the suit has a contrast of ${contrast.toFixed(1)} on its card`);
      // A trump has a yellow face, any other card a neutral one (6.2, the owner, 2026-12-08).
      const [fr = 0, fg = 0, fb = 0] = rgb(getComputedStyle(card).backgroundColor);
      if (card.getAttribute('data-trump') === 'true') {
        if (fr - fb < 40 || fg - fb < 40) out.push(`${name}: a trump's face is not yellow (${fr}, ${fg}, ${fb})`);
      } else if (Math.max(fr, fg, fb) - Math.min(fr, fg, fb) > 6) {
        out.push(`${name}: a card that is not a trump has a tinted face (${fr}, ${fg}, ${fb})`);
      }
      const centre = ((s.top + s.bottom) / 2 - box.top) / box.height;
      if (centre < 0.35 || centre > 0.7)
        out.push(`${name}: the suit's centre is at ${Math.round(centre * 100)}% of the card`);
    }
    return out;
  });
  expect(problems, `hand faces ${label}`).toEqual([]);
}
