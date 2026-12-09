import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { gameFromDeal, parseCards, viewFor, type GameState } from '../engine/index.ts';
import { DEAL_A, bid, pass, partner, run, trump } from '../engine/testkit.ts';
import type { Controller } from '../app/controller.ts';
import { bidTip, discardTip, type Tip } from '../app/learn.ts';
import { firstToSpeak, forcedDealer, southDecides } from '../app/states.ts';
import { DEFAULT_PREFS } from '../app/storage.ts';
import { learnLine } from '../app/words.ts';
import { Table } from './Table.tsx';
import { fakeController, renderTable } from './testkit.tsx';

const LEARN_ON = { ...DEFAULT_PREFS, learn: true };
const ON = { prefs: LEARN_ON };

/** The hand of the design's mockups: J♥ A♥ 10♥ A♣ 9♠ 10♦, which counts 3½ with hearts as trump. */
const MOCKUP = [
  parseCards('JH AH 10H AC 9S 10D'),
  parseCards('10S JS QS KS AS 9H'),
  parseCards('QH KH 9D JD QD KD'),
  parseCards('AD 9C 10C JC QC KC'),
];
/** South is first to speak with the mockup hand. */
const mockupFirst = (): GameState => gameFromDeal({ hands: MOCKUP, dealer: 3 });
/** South bid `level` with the mockup hand and the others passed: South must declare. */
const mockupDeclares = (level: 4 | 5 | 7): GameState => run(mockupFirst(), bid(0, level), pass(1), pass(2), pass(3));

const BID_LINE = 'With ♥︎ trump: 3½ + 1 for partner = 4½. Bid 4.';
const TRUMP_LINE = '♥︎ counts the most: 3½.';
const TOGETHER_LINE = 'On a bid of 4, bring partner along: their six cards are the +1 in your count.';
const CARD_LINE = 'On a bid of 5, take a card: you need almost every trick.';
const DISCARD_9S = "Discard 9♠︎: the lowest card that isn't a trump or an ace, from the shortest suit that has one.";
const DISCARD_10D = "Discard 10♦︎: the lowest card that isn't a trump or an ace, from the shortest suit that has one.";
/** The marks of the mockup hand with hearts as trump: J♥, A♥ and A♣ count 1, 10♥ counts ½. */
const HEARTS_MARKS = { '9S': null, '10H': '½', JH: '1', AH: '1', '10D': null, AC: '1' };

const centre = () => within(screen.getByTestId('centre'));
const tap = (name: string | RegExp) => fireEvent.click(centre().getByRole('button', { name }));
const line = () => screen.queryByTestId('learn-line');
/** The keys that carry the ring, by their text. */
const ringed = () => [...document.querySelectorAll('[data-learn]')].map((el) => el.textContent);
const ringedKey = () => document.querySelector('[data-learn="pick"]');
/** Each card of the hand, by its code, with the text of its mark or null. */
const marks = () =>
  Object.fromEntries(
    [...screen.getByTestId('hand').querySelectorAll('.card')].map((card) => [
      card.getAttribute('data-card'),
      card.querySelector('.learn-mark')?.textContent ?? null,
    ]),
  );
const anyMark = () => document.querySelector('.learn-mark') !== null;
/** Says that the line is there and reads the label, the words and "Why?", all in its accessible name. */
const expectLine = (words: string) => {
  const found = line();
  expect(found).not.toBeNull();
  expect(found!.tagName).toBe('BUTTON');
  expect(found).toHaveAttribute('type', 'button');
  expect(found).toHaveClass('learn-line');
  expect(found).toHaveAccessibleName(`Learn ${words} Why?`);
  expect(found!.querySelector('.learn-label')).toHaveTextContent('Learn');
  expect(found!.querySelector('.learn-why')).toHaveTextContent('Why?');
};
const expectNoTip = () => {
  expect(line()).toBeNull();
  expect(ringed()).toEqual([]);
  expect(anyMark()).toBe(false);
  expect(document.querySelector('.hand[data-marks]')).toBeNull();
};

/** The table alone, as App renders it, with a spy for "Why?". */
function TableOnly({ controller, onWhy }: { controller: Controller; onWhy(tip: Tip): void }) {
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  return (
    <Table
      snap={snap}
      controller={controller}
      covered={false}
      onMenu={() => {}}
      onScoreSheet={() => {}}
      onNewGame={() => {}}
      onWhy={onWhy}
    />
  );
}
function renderTableOnly(game: GameState) {
  const fake = fakeController({ view: viewFor(game, 0), prefs: LEARN_ON });
  const onWhy = vi.fn<(tip: Tip) => void>();
  render(<TableOnly controller={fake.controller} onWhy={onWhy} />);
  return { fake, onWhy };
}

describe('the bid step in Learn mode (Learn mode 5.2)', () => {
  it('reads the count and the bid in one line above the keys, rings the 4 and marks the cards that count', () => {
    renderTable(mockupFirst(), ON);
    expectLine(BID_LINE);
    // Above the keys: the line comes before the first row of keys.
    const panel = screen.getByTestId('bid-panel');
    const firstRow = panel.querySelector('.panel-row')!;
    expect(line()!.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ringed()).toEqual(['4']);
    expect(ringedKey()).toHaveAttribute('data-bid', '4');
    expect(ringedKey()).toHaveAttribute('data-learn', 'pick');
    expect(marks()).toEqual(HEARTS_MARKS);
  });
  it('leaves every key and card with its own name', () => {
    renderTable(mockupFirst(), ON);
    expect(centre().getByRole('button', { name: '4' })).toHaveAttribute('data-learn', 'pick');
    const hand = within(screen.getByTestId('hand'));
    expect(hand.getByRole('button', { name: 'Jack of hearts' })).toBeVisible();
    expect(hand.getByRole('button', { name: '10 of hearts' })).toBeVisible();
    for (const mark of screen.getByTestId('hand').querySelectorAll('.learn-mark'))
      expect(mark).toHaveAttribute('aria-hidden', 'true');
  });
  it('rings Pass when the count does not beat the bid to beat', () => {
    renderTable(run(gameFromDeal({ hands: MOCKUP, dealer: 0 }), bid(1, 4), pass(2), pass(3)), ON);
    expect(ringed()).toEqual(['Pass']);
    expect(ringedKey()).toHaveAttribute('data-call', 'pass');
  });
  it('rings a pepper key, for the forced dealer too', () => {
    renderTable(firstToSpeak(), ON);
    expect(ringedKey()).toHaveAttribute('data-call', 'little');
    expect(ringed()).toHaveLength(1);
    cleanup();
    renderTable(forcedDealer(), ON);
    expectLine('With ♠︎ trump: 5 + 1 for partner = 6. Little pepper.');
    expect(ringedKey()).toHaveAttribute('data-call', 'little');
    expect(ringed()).toHaveLength(1);
  });
});

describe('the trump step in Learn mode (Learn mode 5.3)', () => {
  it('rings the best trump, and the marks stay', () => {
    renderTable(mockupDeclares(4), ON);
    expectLine(TRUMP_LINE);
    expect(ringedKey()).toHaveAttribute('data-trump', '1');
    expect(ringed()).toHaveLength(1);
    expect(marks()).toEqual(HEARTS_MARKS);
  });
});

describe('partner or a card in Learn mode (Learn mode 5.4)', () => {
  it('rings "Bring partner along" on a bid of 4, with no marks', () => {
    renderTable(mockupDeclares(4), ON);
    tap(/^Hearts/);
    expectLine(TOGETHER_LINE);
    expect(ringedKey()).toHaveAccessibleName('Bring partner along');
    expect(ringed()).toHaveLength(1);
    expect(anyMark()).toBe(false);
  });
  it('rings "Take a card" on a bid of 5', () => {
    renderTable(mockupDeclares(5), ON);
    tap(/^Hearts/);
    expectLine(CARD_LINE);
    expect(ringedKey()).toHaveTextContent(/^Take a card/);
    expect(ringed()).toHaveLength(1);
  });
  it('goes back to the trump tip with Back', () => {
    renderTable(mockupDeclares(4), ON);
    tap(/^Hearts/);
    tap('Back');
    expectLine(TRUMP_LINE);
    expect(ringedKey()).toHaveAttribute('data-trump', '1');
    expect(marks()).toEqual(HEARTS_MARKS);
  });
});

describe('the discard in Learn mode (Learn mode 5.5)', () => {
  it('marks the card the tip names "Out", and words the rule', () => {
    renderTable(mockupDeclares(5), ON);
    tap(/^Hearts/);
    tap(/^Take a card/);
    expectLine(DISCARD_9S);
    expect(marks()).toEqual({ '9S': 'Out', '10H': null, JH: null, AH: null, '10D': null, AC: null });
    expect(ringed()).toEqual([]);
  });
  it('follows the trump drafted: back to the trump step, clubs gives the tip for clubs, spades its own card', () => {
    const { onWhy } = renderTableOnly(mockupDeclares(5));
    const view = viewFor(mockupDeclares(5), 0);
    tap(/^Hearts/);
    tap(/^Take a card/);
    tap('Back');
    tap('Back');
    tap(/^Clubs/);
    tap(/^Take a card/);
    expectLine(learnLine(discardTip(view, 3)!));
    fireEvent.click(line()!);
    expect(onWhy).toHaveBeenLastCalledWith(discardTip(view, 3));
    expect(onWhy.mock.lastCall?.[0]).toMatchObject({ step: 'discard', trump: 3 });
    tap('Back');
    tap('Back');
    tap(/^Spades/);
    tap(/^Take a card/);
    expectLine(DISCARD_10D);
    expect(marks()).toMatchObject({ '10D': 'Out', '9S': null });
  });
});

describe('a declaration saved partway through, in Learn mode (Learn mode 5.4, 5.5)', () => {
  it("shows the partner tip with the engine at partner, on the engine's trump", () => {
    renderTable(run(mockupDeclares(5), trump(0, 1)), ON);
    expectLine(CARD_LINE);
    expect(ringedKey()).toHaveTextContent(/^Take a card/);
  });
  it("shows the discard tip with the engine at the discard, on the engine's trump", () => {
    renderTable(run(mockupDeclares(5), trump(0, 0), partner(0, 'card')), ON);
    expectLine(DISCARD_10D);
    expect(marks()).toMatchObject({ '10D': 'Out', '9S': null });
  });
});

describe('turning Learn mode on and off (Learn mode 5.1, 5.7)', () => {
  it('shows no line, ring or mark at any step with Learn mode off', () => {
    renderTable(mockupFirst());
    expect(screen.getByTestId('bid-panel')).toBeVisible();
    expectNoTip();
    expect(screen.getByTestId('table')).not.toHaveAttribute('data-learn-mode');
  });
  it('shows no line, ring or mark through a whole declaration with Learn mode off', () => {
    renderTable(mockupDeclares(5));
    expectNoTip();
    tap(/^Hearts/);
    expectNoTip();
    tap(/^Take a card/);
    expectNoTip();
    fireEvent.click(screen.getByTestId('hand').querySelector('[data-card="9S"]')!);
    expectNoTip();
  });
  it('shows the tip at once when turned on, and takes it away when turned off', () => {
    const fake = renderTable(mockupFirst());
    expectNoTip();
    fake.set({ prefs: LEARN_ON });
    expectLine(BID_LINE);
    expect(ringed()).toEqual(['4']);
    expect(marks()).toEqual(HEARTS_MARKS);
    expect(screen.getByTestId('table')).toHaveAttribute('data-learn-mode', 'true');
    fake.set({ prefs: { ...LEARN_ON, learn: false } });
    expectNoTip();
    expect(screen.getByTestId('table')).not.toHaveAttribute('data-learn-mode');
  });
});

describe('"Why?" in Learn mode (Learn mode 5.6)', () => {
  it('is the line itself, a button that hands the tip over and makes no call', () => {
    const { fake, onWhy } = renderTableOnly(mockupFirst());
    fireEvent.click(centre().getByRole('button', { name: /Why\?$/ }));
    expect(onWhy).toHaveBeenCalledTimes(1);
    expect(onWhy).toHaveBeenCalledWith(bidTip(viewFor(mockupFirst(), 0)));
    expect(fake.sent()).toEqual([]);
  });
});

describe('no tip where Learn mode has nothing to say (Learn mode 2, 5.4, 5.7)', () => {
  it("on big pepper's partner step", () => {
    renderTable(mockupDeclares(7), ON);
    expectLine(TRUMP_LINE);
    tap(/^Hearts/);
    expect(screen.getByTestId('declare-partner')).toBeVisible();
    expectNoTip();
  });
  it('on the pepper confirmation', () => {
    renderTable(firstToSpeak(), ON);
    tap(/^Little pepper/);
    expect(screen.getByTestId('pepper-confirm')).toBeVisible();
    expect(line()).toBeNull();
    expect(ringed()).toEqual([]);
    // The confirmation is still the turn to call: the marks of the count stay on the cards (5.2).
    expect(Object.values(marks()).filter((mark) => mark !== null)).toHaveLength(5);
  });
  it('on the opinion and the decision', () => {
    // West bid 4 in hearts with East along: North gives the opinion, then South decides.
    const opinion = run(
      gameFromDeal({ hands: DEAL_A, dealer: 0 }),
      bid(1, 4),
      pass(2),
      pass(3),
      pass(0),
      trump(1, 1),
      partner(1, 'together'),
    );
    renderTable(opinion, ON);
    expect(screen.getByTestId('story')).toBeVisible();
    expectNoTip();
    cleanup();
    renderTable(southDecides(), ON);
    expect(screen.getByTestId('decide-panel')).toBeVisible();
    expectNoTip();
  });
  it('when a computer player is to call or is the bidder', () => {
    // West is to call.
    renderTable(gameFromDeal({ hands: DEAL_A, dealer: 0 }), ON);
    expectNoTip();
    // North bid 3 and names the trump, then chooses partner or a card.
    const northDeclares = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), bid(2, 3), pass(3), pass(0));
    for (const game of [northDeclares, run(northDeclares, trump(2, 1))]) {
      cleanup();
      renderTable(game, ON);
      expect(screen.getByTestId('story')).toBeVisible();
      expectNoTip();
    }
  });
  it('while a picked-up game waits for a tap, or a deal is shown', () => {
    renderTable(mockupFirst(), { ...ON, waitingForTap: true });
    expect(screen.getByTestId('carry-on')).toBeVisible();
    expectNoTip();
    cleanup();
    renderTable(mockupFirst(), { ...ON, showingDeal: { hand: 1, ms: 1500 } });
    expectNoTip();
  });
});
