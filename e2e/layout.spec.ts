// Spec 11.1 item 8: seven sizes, each checked in each state, with three assertions; and the cards' shape (6.6).
import { expect, test, type Page } from '@playwright/test';
import { gameFromDeal, type GameState } from '../src/engine/index.ts';
import {
  DEAL_A,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  playCards,
  run,
  trump,
} from '../src/engine/testkit.ts';
import {
  firstToSpeak,
  gameWon,
  handScored,
  southDecides,
  southHandsOver,
  southMustDeclare,
  southDecidedToLead,
  southMustFollow,
  southToLead,
} from '../src/app/states.ts';
import { humanStep, openWith, stopClock, waiting } from './helpers.ts';
import {
  expectCardsWhole,
  expectHandFaces,
  expectNoOverlap,
  expectNoScroll,
  expectTapTargets,
  SIZES,
} from './layout.ts';

const centre = (page: Page) => page.getByTestId('centre');
const tap = (page: Page, name: string | RegExp) => centre(page).getByRole('button', { name }).click();
const allEight = () => firstToSpeak({ lowestBid: 1, noTrumpLead: 'left' });
/** South named hearts and took a card: North handed over the jack of hearts and sits out. South leads. */
const rightBowerFromNorth = () =>
  run(
    southMustDeclare(),
    trump(0, 1),
    partner(0, 'card'),
    discard(0, '9D'),
    handover(2, 'JH'),
    opinion(1, 'maybe'),
    decide(3, true),
  );

const STATES: [string, () => GameState, (page: Page) => Promise<void>][] = [
  [
    'bidding with all eight buttons',
    allEight,
    async (page) => {
      await expect(centre(page).getByRole('button')).toHaveCount(8);
    },
  ],
  ['bidding against a little pepper', () => run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 6)), async () => {}],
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
  // The most a card in the hand carries: its rank, its suit and the mark of a card from North. No bower word (the owner,
  // 2026-12-08).
  [
    'play, holding the right bower that North handed over',
    rightBowerFromNorth,
    async (page) => {
      const jack = page.getByTestId('hand').locator('[data-card="JH"]');
      await expect(jack.locator('.bower')).toHaveCount(0);
      await expect(jack.locator('.from-north')).toHaveCount(1);
    },
  ],
  // Trumps on a gold face (the owner, 2026-12-08): the hand's trumps may be played, or may not.
  ['play, holding trumps that may be played', southToLead, async () => {}],
  [
    'play, holding trumps that may not be played',
    // West won trick 1 with the ace of diamonds and led the king of hearts: South holds four spades, all dimmed.
    () => playCards(southToLead(), '9D AD QD 10D KH'),
    async (page) => {
      const hand = page.getByTestId('hand');
      await expect(hand.locator('[data-trump="true"][data-state="dimmed"]')).toHaveCount(4);
    },
  ],
  ['the hand result', () => handScored([103, -14]), async () => {}],
  ['game over', gameWon, async () => {}],
  // The hand holds only "Skip to result". The page's clock is stopped first, or the computer players would play the
  // hand out at once.
  [
    'sitting out, with "Skip to result"',
    southHandsOver,
    async (page) => {
      await page.clock.install();
      await stopClock(page);
      await page.getByRole('button', { name: 'Jack of spades' }).click();
      await tap(page, 'Hand over jack of spades');
      await expect(page.getByTestId('hand').getByRole('button')).toHaveText(['Skip to result']);
    },
  ],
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
      await expectCardsWhole(page, label);
      await expectHandFaces(page, label);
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
      await expectCardsWhole(page, label);
      await expectHandFaces(page, label);
    }
  });
}

// The owner, 2026-12-08: on the winning card "Wins" was half off. The jack of clubs, led as the left bower and winning,
// carries the most words a card can: its rank, its suit, "Left", "Led" and "Wins". The app clears a finished trick
// after a pause, so the page's clock is held while the trick shows.
test('a finished trick fits at every size: the winner was led and is a bower (6.2, 6.6, 11.1 item 8)', async ({
  page,
}) => {
  await page.clock.install();
  await openWith(page, playCards(southToLead(), 'JC 10S 9S 9C'), '');
  await humanStep(page);
  await page.clock.pauseAt(Date.now() + 100);
  const trick = page.getByTestId('trick-area');
  await expect(trick.locator('.card')).toHaveCount(4);
  await expect(trick.locator('[data-card="JC"][data-wins="true"][data-led="true"] .bower')).toHaveText('Left');
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    const label = `in a finished trick at ${width} by ${height}`;
    await expectNoScroll(page, label);
    await expectNoOverlap(page, label);
    await expectTapTargets(page, label);
    await expectCardsWhole(page, label);
  }
  await expect(trick.locator('.card')).toHaveCount(4);
});

// A wider typeface than this machine's must not squeeze the score: GitHub's Linux runner found that it did.
// Verdana (Windows, Mac) and DejaVu Sans (Linux) are among the widest common sans-serif faces.
const WIDE_FONT = "body { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }";
const WIDE: [string, () => GameState][] = [
  ['the score strip', () => southDecides(6, [103, -14])],
  ['bidding with all eight buttons', allEight],
  // A bid of 1 stands: the headline's number and every button below it.
  [
    'bidding to beat a bid of 1',
    () => run(gameFromDeal({ hands: DEAL_A, dealer: 2, settings: { lowestBid: 1, noTrumpLead: 'left' } }), bid(3, 1)),
  ],
];
for (const [name, game] of WIDE) {
  test(`a wide font squeezes nothing at 320 by 450: ${name} (6.2, 11.1 item 8)`, async ({ page }) => {
    await openWith(page, game());
    // The state as prepared: the human has not yet acted, so the bid panel is what the test looks at.
    if (name === 'the score strip') await humanStep(page);
    else {
      if ((await waiting(page)) === 'carry-on') await centre(page).getByRole('button', { name: 'Carry on' }).click();
      await expect(page.getByTestId('bid-panel')).toBeVisible();
    }
    await page.setViewportSize({ width: 320, height: 450 });
    await page.addStyleTag({ content: WIDE_FONT });
    const label = `in a wide font at 320 by 450 in "${name}"`;
    await expectNoScroll(page, label);
    await expectNoOverlap(page, label);
    await expectTapTargets(page, label);
    await expectCardsWhole(page, label);
  });
}

// West speaks first when South deals. A seat's name is one word: it must not break in the 52px side column ("Wes" / "t"),
// in this machine's typeface or in a wide one. The page's clock is stopped, or West would call at once.
for (const [name, css] of [
  ['the usual font', ''],
  ['a wide font', WIDE_FONT],
] as const) {
  test(`West to act keeps every seat name on one line at every size, in ${name} (6.2, Midnight)`, async ({ page }) => {
    await page.clock.install();
    await openWith(page, gameFromDeal({ hands: DEAL_A, dealer: 0 }));
    await stopClock(page);
    await expect(page.locator('.seat-1')).toHaveAttribute('data-turn', 'true');
    if (css) await page.addStyleTag({ content: css });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const label = `with West to act in ${name} at ${width} by ${height}`;
      const tall = await page.locator('.seat-name').evaluateAll((names) =>
        names.flatMap((el) => {
          const lines = el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight || '0');
          return lines > 1.6 || Number.isNaN(lines)
            ? [`${el.textContent}: ${el.getBoundingClientRect().height}px`]
            : [];
        }),
      );
      expect(tall, `a seat name on more than one line ${label}`).toEqual([]);
      await expectNoScroll(page, label);
      await expectNoOverlap(page, label);
      await expectTapTargets(page, label);
    }
  });
}

// The headline comes in as the panel appears (Midnight). A pepper's words are nearly as wide as the centre, so from the
// first frame of that entrance they must stay inside it: GitHub's Linux runner caught "Little pepper", drawn at 1.15 times
// its size, running past the centre at 320 by 450. The entrance is started again and held at its first frame.
for (const [pepper, bidOf] of [
  ['a little pepper', 6],
  ['a big pepper', 7],
] as const) {
  for (const [name, css] of [
    ['the usual font', ''],
    ['a wide font', WIDE_FONT],
  ] as const) {
    test(`${pepper} to beat stays inside the centre from the headline's first frame, at every size, in ${name} (6.2, Midnight)`, async ({
      page,
    }) => {
      await openWith(page, run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, bidOf)));
      if ((await waiting(page)) === 'carry-on') await centre(page).getByRole('button', { name: 'Carry on' }).click();
      await expect(page.getByTestId('bid-panel').locator('.hb-num')).toBeVisible();
      if (css) await page.addStyleTag({ content: css });
      await page.locator('.hb-num').evaluate((num) => {
        num.style.animation = 'none';
        num.getBoundingClientRect();
        num.style.animation = '';
        for (const entrance of num.getAnimations()) {
          entrance.pause();
          entrance.currentTime = 0;
        }
      });
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await expectNoScroll(page, `at the headline's first frame in ${name} at ${width} by ${height}`);
      }
    });
  }
}

// The trick's cards keep the face they had before Midnight: 0.9rem (14.4px) at 44 wide, in proportion at 56 wide.
test('a trick card keeps its face size, 14.4px on a short screen and 18.3px on a tall one (6.6, Midnight)', async ({
  page,
}) => {
  await page.clock.install();
  await openWith(page, playCards(southToLead(), 'JC 10S 9S 9C'), '');
  await humanStep(page);
  await page.clock.pauseAt(Date.now() + 100);
  const card = page.getByTestId('trick-area').locator('.card').first();
  await page.setViewportSize({ width: 375, height: 550 });
  await expect(card).toHaveCSS('font-size', '14.4px');
  await page.setViewportSize({ width: 430, height: 800 });
  const tall = await card.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(tall).toBeCloseTo((14.4 * 56) / 44, 1);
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
