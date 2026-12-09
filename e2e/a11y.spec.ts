// Spec 11.1 item 10: a scan of every screen, and one hand played by keyboard alone.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { GameState } from '../src/engine/index.ts';
import {
  firstToSpeak,
  forcedDealer,
  gameWon,
  handScored,
  midTrick,
  southDecides,
  southHandsOver,
  southMustDeclare,
  southMustFollow,
  southSitsOut,
} from '../src/app/states.ts';
import { humanStep, openWith, waiting } from './helpers.ts';

const centre = (page: Page) => page.getByTestId('centre');
const tap = (page: Page, name: string | RegExp) => centre(page).getByRole('button', { name }).click();
const menu = async (page: Page, entry: string) => {
  await page.getByRole('button', { name: 'Menu' }).click();
  if (entry !== 'Menu') await page.getByRole('dialog').getByRole('button', { name: entry }).click();
};
const none = async () => {};

/** Every screen: its name, the saved game to open on (null for none), and how to get there once it is open. */
const SCREENS: [string, (() => GameState) | null, (page: Page) => Promise<void>, { learn?: boolean }?][] = [
  ['Home', null, none],
  ['Home with a game saved', midTrick, (page) => menu(page, 'Home')],
  ['where things stand', midTrick, none],
  ['bidding', () => firstToSpeak({ lowestBid: 1, noTrumpLead: 'left' }), async (page) => void (await humanStep(page))],
  [
    'a pepper confirmation',
    () => firstToSpeak(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Little pepper/);
    },
  ],
  ['the declaration: trump', () => southMustDeclare(), async (page) => void (await humanStep(page))],
  [
    'the declaration: partner or card',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
    },
  ],
  [
    'the declaration: the discard',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
      await tap(page, /^Take a card/);
      await page.getByRole('button', { name: 'Ace of hearts' }).click();
    },
  ],
  [
    'handing over a card',
    southHandsOver,
    async (page) => {
      await humanStep(page);
      await page.getByRole('button', { name: 'Jack of spades' }).click();
    },
  ],
  ['play it or let them have it', () => southDecides(), async (page) => void (await humanStep(page))],
  ['play, with cards that cannot be played', southMustFollow, async (page) => void (await humanStep(page))],
  ['sitting out', southSitsOut, none],
  ['the hand result', () => handScored(), async (page) => void (await humanStep(page))],
  ['game over', gameWon, none],
  ['the menu', midTrick, (page) => menu(page, 'Menu')],
  ['This hand', midTrick, (page) => menu(page, 'This hand')],
  ['Score sheet', () => handScored(), (page) => menu(page, 'Score sheet')],
  ['How to play', midTrick, (page) => menu(page, 'How to play')],
  ['Settings', midTrick, (page) => menu(page, 'Settings')],
  ['New game, asking first', midTrick, (page) => menu(page, 'New game')],
  [
    'Learn mode: why this bid',
    () => firstToSpeak(),
    async (page) => {
      await humanStep(page);
      await page.getByTestId('learn-line').click();
    },
    { learn: true },
  ],
  [
    'Learn mode: partner or a card, why',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
      await page.getByTestId('learn-line').click();
    },
    { learn: true },
  ],
  [
    'Learn mode: the discard, why',
    () => southMustDeclare(),
    async (page) => {
      await humanStep(page);
      await tap(page, /^Hearts/);
      await tap(page, /^Take a card/);
      await page.getByTestId('learn-line').click();
    },
    { learn: true },
  ],
];

for (const [name, game, reach, options] of SCREENS) {
  test(`no serious accessibility problem: ${name} (11.1 item 10)`, async ({ page }) => {
    if (game === null) await page.goto('./');
    else await openWith(page, game(), undefined, options);
    await reach(page);
    // For a moment after a tap on the centre's buttons, or one that carries the game on, the centre is marked
    // aria-disabled, and axe does not check the contrast of what is disabled: the scan waits for the moment to pass,
    // so that the centre is checked too.
    await expect(page.locator('[data-testid="centre"][aria-disabled="true"]')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

/** Tab until the control has the focus, then Enter: nothing but the keyboard. */
async function press(page: Page, control: Locator): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await control.evaluate((el) => el === document.activeElement)) {
      await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached the control.');
}

test('one hand is played by keyboard alone (11.1 item 10)', async ({ page }) => {
  // The forced dealer names clubs, so the hand must be played: six tricks, every card by keyboard.
  await openWith(page, forcedDealer());
  // The menu opens by keyboard, and Escape gives the focus back to the Menu button.
  await press(page, page.getByRole('button', { name: 'Menu' }));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();
  let played = 0;
  for (let i = 0; i < 40; i++) {
    const kind = await waiting(page);
    if (kind === 'result') break;
    if (kind === 'carry-on') await press(page, centre(page).getByRole('button', { name: 'Carry on' }));
    else if (kind === 'bid') await press(page, centre(page).getByRole('button', { name: '3', exact: true }));
    else if (kind === 'declare') {
      await press(page, centre(page).getByRole('button', { name: /^Clubs/ }));
      await press(page, centre(page).getByRole('button', { name: 'Bring partner along' }));
    } else if (kind === 'play') {
      await press(page, page.getByTestId('hand').locator('[data-state="playable"]').first());
      played += 1;
    } else throw new Error(`Unexpected step: ${kind}`);
  }
  expect(played).toBe(6);
  await expect(page.getByTestId('result-panel')).toContainText('You bid 3 and took');
  await press(page, centre(page).getByRole('button', { name: /^(Next hand|See result)$/ }));
  await expect(page.getByTestId('result-panel')).toHaveCount(0);
});
