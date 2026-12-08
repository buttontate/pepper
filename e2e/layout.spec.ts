// Spec 11.1 item 8: seven sizes, each checked in each state, with three assertions.
import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';
import {
  firstToSpeak,
  handScored,
  southDecides,
  southMustDeclare,
  southDecidedToLead,
  southMustFollow,
  southToLead,
} from '../src/app/states.ts';
import { humanStep, openWith } from './helpers.ts';
import { expectNoOverlap, expectNoScroll, expectTapTargets } from './layout.ts';

const SIZES = [
  [320, 450],
  [375, 550],
  [430, 740], // upright
  [667, 330],
  [844, 340], // on its side
  [768, 1024],
  [1280, 800],
] as const;
const centre = (page: Page) => page.getByTestId('centre');
const tap = (page: Page, name: string | RegExp) => centre(page).getByRole('button', { name }).click();
const allEight = () => firstToSpeak({ lowestBid: 1, noTrumpLead: 'left' });

const STATES: [string, () => GameState, (page: Page) => Promise<void>][] = [
  [
    'bidding with all eight buttons',
    allEight,
    async (page) => {
      await expect(centre(page).getByRole('button')).toHaveCount(8);
    },
  ],
  ['a pepper confirmation', allEight, (page) => tap(page, /^Big pepper/)],
  ['the declaration: trump', () => southMustDeclare(), async () => {}],
  ['the declaration: partner or card', () => southMustDeclare(), (page) => tap(page, /^Spades/)],
  [
    'the declaration: the discard',
    () => southMustDeclare(),
    async (page) => {
      await tap(page, /^Spades/);
      await tap(page, /^Take a card/);
      await page.getByRole('button', { name: '9 of diamonds' }).click();
    },
  ],
  // Scores of three digits and below zero, for the score strip at 320 pixels.
  ['play it or let them have it', () => southDecides(6, [103, -14]), async () => {}],
  ['play', southMustFollow, async () => {}],
  ['the hand result', () => handScored([103, -14]), async () => {}],
];

for (const [name, game, reach] of STATES) {
  test(`layout holds at every size: ${name} (11.1 item 8)`, async ({ page }) => {
    await openWith(page, game());
    await humanStep(page);
    await reach(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const label = `in "${name}" at ${width} by ${height}`;
      await expectNoScroll(page, label);
      await expectNoOverlap(page, label);
      await expectTapTargets(page, label);
    }
  });
}

// The talk's speech bubbles (the owner, 2026-12-08): West's and East's sit in the narrow side columns; North's and
// the human's own are the large ones, and both stay on the table while the human chooses a lead.
const TALK: [string, () => GameState][] = [
  ["the other team's talk", southToLead],
  ["our team's talk, North's words and the human's own", southDecidedToLead],
];
for (const [name, game] of TALK) {
  test(`the talk fits at every size: ${name} (6.2, 11.1 item 8)`, async ({ page }) => {
    await openWith(page, game());
    await humanStep(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const label = `in ${name} at ${width} by ${height}`;
      await expectNoScroll(page, label);
      await expectNoOverlap(page, label);
      await expectTapTargets(page, label);
    }
  });
}

// A wider typeface than this machine's must not squeeze the score: GitHub's Linux runner found that it did.
// Verdana (Windows, Mac) and DejaVu Sans (Linux) are among the widest common sans-serif faces.
test('a wide font squeezes nothing in the score strip at 320 by 450 (6.2, 11.1 item 8)', async ({ page }) => {
  await openWith(page, southDecides(6, [103, -14]));
  await humanStep(page);
  await page.setViewportSize({ width: 320, height: 450 });
  await page.addStyleTag({ content: "body { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" });
  const label = 'in a wide font at 320 by 450';
  await expectNoScroll(page, label);
  await expectNoOverlap(page, label);
  await expectTapTargets(page, label);
});

test('turning the phone during the discard keeps the choice (11.1 item 8, 11.2 item 5)', async ({ page }) => {
  await openWith(page, southMustDeclare());
  await humanStep(page);
  await tap(page, /^Spades/);
  await tap(page, /^Take a card/);
  await page.getByRole('button', { name: '9 of diamonds' }).click();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.locator('[data-card="9D"]')).toHaveAttribute('data-selected', 'true');
  await page.setViewportSize({ width: 375, height: 667 });
  await tap(page, 'Discard 9 of diamonds');
  await expect(page.getByTestId('hand').locator('[data-card="9D"]')).toHaveCount(0);
});

test('six cards fit across 320 pixels, none covering another (6.2)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await openWith(page, southMustFollow());
  await humanStep(page);
  const boxes = await page
    .getByTestId('hand')
    .locator('[data-card]')
    .evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().toJSON()));
  expect(boxes).toHaveLength(6);
  for (const [i, box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (i > 0) expect(box.left).toBeGreaterThanOrEqual(boxes[i - 1]!.right);
  }
  expect(boxes[5]!.right).toBeLessThanOrEqual(320);
});
