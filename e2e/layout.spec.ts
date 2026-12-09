// Spec 11.1 item 8: seven sizes, each checked in each state, with three assertions; and the cards' shape (6.6).
import { expect, test, type Page } from '@playwright/test';
import { gameFromDeal, parseCards, type GameState } from '../src/engine/index.ts';
import {
  DEAL_A,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  playCards,
  run,
  trump,
} from '../src/engine/testkit.ts';
import {
  firstToSpeak,
  forcedDealer,
  gameWon,
  handScored,
  midTrick,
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

/** South holds the longest trump line there is: a deduction and three trumps that tie (Learn mode 5.3). */
const LONGEST_TRUMP_LINE = '♠︎ counts the most: 2½ − ½ short of trumps = 2. ♥︎, ♦︎ and no trump tie; ♠︎ comes first.';
const longestTrumpLine = (): GameState => {
  const south = parseCards('9S AS 9H 9D KC AC');
  const rest = Array.from({ length: 24 }, (_, card) => card).filter((card) => !south.includes(card));
  const hands = [south, rest.slice(0, 6), rest.slice(6, 12), rest.slice(12)];
  return run(gameFromDeal({ hands, dealer: 3 }), bid(0, 3), pass(1), pass(2), pass(3));
};

// Learn mode (Learn mode 5.2 to 5.5): each of the bidder's four calls with its tip, at the seven sizes and in a wide font
// at 320 by 450. The line, the ring and the marks must all fit, and none of them may be hidden to make room. On Deal A
// five of South's cards count with spades as trump; the discard marks one card. Play has no tip, but Learn mode sets
// North's seat in a row on short screens, so it is checked too.
const LEARN: [
  string,
  string,
  () => GameState,
  (page: Page) => Promise<void>,
  { ring: number; marks: number } | null,
][] = [
  [
    'the first call with the lowest bid at 1',
    '5.2',
    allEight,
    async (page) => {
      await expect(centre(page).locator('[data-call]')).toHaveCount(8);
    },
    { ring: 1, marks: 5 },
  ],
  [
    'a bid to beat',
    '5.2',
    () => run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 4)),
    async () => {},
    { ring: 1, marks: 5 },
  ],
  ['the forced dealer', '5.2', forcedDealer, async () => {}, { ring: 1, marks: 5 }],
  ['the trump step', '5.3', () => southMustDeclare(4), async () => {}, { ring: 1, marks: 5 }],
  [
    'the trump step with the longest line',
    '5.3',
    longestTrumpLine,
    async (page) => {
      await expect(page.getByTestId('learn-line')).toContainText(LONGEST_TRUMP_LINE);
    },
    { ring: 1, marks: 4 },
  ],
  ['the partner step', '5.4', () => southMustDeclare(4), (page) => tap(page, /^Spades/), { ring: 1, marks: 0 }],
  [
    'the discard step',
    '5.5',
    () => southMustDeclare(5),
    async (page) => {
      await tap(page, /^Spades/);
      await tap(page, /^Take a card/);
    },
    { ring: 0, marks: 1 },
  ],
  [
    'the discard step with the marked card chosen',
    '5.5',
    () => southMustDeclare(5),
    async (page) => {
      await tap(page, /^Spades/);
      await tap(page, /^Take a card/);
      const marked = page.getByTestId('hand').locator('[data-card="9D"]');
      await expect(marked.locator('.learn-mark')).toHaveText('Out');
      await marked.click();
      await expect(marked).toHaveAttribute('data-selected', 'true');
      await expect(centre(page).getByRole('button', { name: 'Discard 9 of diamonds' })).toBeVisible();
    },
    { ring: 0, marks: 1 },
  ],
  [
    'play',
    '3',
    midTrick,
    async (page) => {
      await expect(page.getByTestId('hand').locator('[data-state="playable"]').first()).toBeVisible();
      await expect(page.getByTestId('table')).toHaveAttribute('data-learn-mode', 'true');
    },
    null,
  ],
];
/** Opens the state with Learn mode on, carries the picked-up game on, and reaches the step. */
async function openLearn(page: Page, game: () => GameState, reach: (page: Page) => Promise<void>) {
  await openWith(page, game(), '?pace=off', { learn: true });
  if ((await waiting(page)) === 'carry-on') await centre(page).getByRole('button', { name: 'Carry on' }).click();
  await reach(page);
}
/**
 * The tip shows whole: the line, the ring on one key (none at the discard) and the marks on the cards. With no tip (null),
 * there is no line, ring or mark.
 */
async function expectTip(page: Page, tip: { ring: number; marks: number } | null, label: string) {
  if (tip === null) {
    await expect(page.getByTestId('learn-line'), `no line ${label}`).toHaveCount(0);
    await expect(page.locator('[data-learn="pick"]'), `no ring ${label}`).toHaveCount(0);
    await expect(page.locator('.learn-mark'), `no mark ${label}`).toHaveCount(0);
    return;
  }
  const { ring, marks } = tip;
  await expect(page.getByTestId('learn-line'), `the line ${label}`).toBeVisible();
  await expect(page.locator('[data-learn="pick"]'), `the ring ${label}`).toHaveCount(ring);
  if (ring > 0) await expect(page.locator('[data-learn="pick"]'), `the ring ${label}`).toBeVisible();
  await expect(page.getByTestId('hand').locator('.learn-mark'), `the marks ${label}`).toHaveCount(marks);
  for (const mark of await page.getByTestId('hand').locator('.learn-mark').all())
    await expect(mark, `a mark ${label}`).toBeVisible();
  // The chip and "Why?" are drawn with a background or a border, which reach as far as their boxes. A box no taller than
  // one line of the line's text stays clear of the lines above and below: an inline box is centred on its own line, and
  // an inline block can only make its own line taller (Learn mode 5.2).
  const tall = await page.getByTestId('learn-line').evaluate((line) => {
    const lineHeight = parseFloat(getComputedStyle(line).lineHeight);
    return [...line.querySelectorAll('.learn-label, .learn-why')].flatMap((part) => {
      const height = part.getBoundingClientRect().height;
      return height > lineHeight + 0.5
        ? [`${part.className} is ${height.toFixed(1)}px high in a ${lineHeight}px line`]
        : [];
    });
  });
  expect(tall, `the chip and "Why?" reach into the next line ${label}`).toEqual([]);
}
for (const [name, section, game, reach, tip] of LEARN) {
  test(`layout holds at every size in Learn mode: ${name} (Learn mode ${section}, 11.1 item 8)`, async ({ page }) => {
    await openLearn(page, game, reach);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const label = `in Learn mode, "${name}", at ${width} by ${height}`;
      await expectTip(page, tip, label);
      await expectNoScroll(page, label);
      await expectNoOverlap(page, label);
      await expectTapTargets(page, label);
      await expectCardsWhole(page, label);
      await expectHandFaces(page, label);
    }
  });
  test(`a wide font squeezes nothing at 320 by 450 in Learn mode: ${name} (Learn mode ${section}, 11.1 item 8)`, async ({
    page,
  }) => {
    await openLearn(page, game, reach);
    await page.setViewportSize({ width: 320, height: 450 });
    await page.addStyleTag({ content: WIDE_FONT });
    const label = `in Learn mode, "${name}", in a wide font at 320 by 450`;
    await expectTip(page, tip, label);
    await expectNoScroll(page, label);
    await expectNoOverlap(page, label);
    await expectTapTargets(page, label);
    await expectCardsWhole(page, label);
    await expectHandFaces(page, label);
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
