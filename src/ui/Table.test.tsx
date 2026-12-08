import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, gameFromDeal, viewFor, type GameState } from '../engine/index.ts';
import {
  DEAL_A,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  trump,
} from '../engine/testkit.ts';
import {
  firstToSpeak,
  handScoredByNorth,
  midTrick,
  southDecidedToLead,
  southMustDeclare,
  southMustFollow,
  southToLead,
} from '../app/states.ts';
import { trumpLine } from '../app/words.ts';
import { SETTLE_MS } from './Table.tsx';
import { renderTable } from './testkit.tsx';

const cards = () => within(screen.getByTestId('hand')).getAllByRole('button');
const codes = () => cards().map((card) => card.getAttribute('data-card'));
const card = (code: string) => cards().find((c) => c.getAttribute('data-card') === code)!;
const turnSignals = () =>
  [...document.querySelectorAll('[data-turn="true"]')].map((el) => el.getAttribute('data-testid'));
/** South took a card: the 9 of diamonds went out, North's 9 of spades came in, and West and East chose to play. */
const southTookACard = (): GameState =>
  run(
    southMustDeclare(),
    trump(0, 0),
    partner(0, 'card'),
    discard(0, '9D'),
    handover(2, '9S'),
    opinion(1, 'maybe'),
    decide(3, true),
  );

describe('the hand (6.2)', () => {
  it('is sorted with trump first and the left bower among the trumps', () => {
    renderTable(southToLead());
    expect(codes()).toEqual(['JS', 'JC', 'AS', 'KS', 'AH', '9D']);
  });
  it('marks both bowers in the hand by their spoken names, and prints no bower word there (6.2, 6.7, the owner 2026-12-08)', () => {
    renderTable(southToLead());
    expect(card('JS')).toHaveAccessibleName('Jack of spades, right bower');
    expect(card('JS')).not.toHaveTextContent('Right');
    expect(card('JS').querySelector('.bower')).toBeNull();
    expect(card('JC')).toHaveAccessibleName('Jack of clubs, left bower');
    expect(card('JC')).not.toHaveTextContent('Left');
    expect(card('JC').querySelector('.bower')).toBeNull();
    expect(card('AH')).toHaveAccessibleName('Ace of hearts');
  });
  const trumps = () => codes().filter((code) => card(code!).getAttribute('data-trump') === 'true');
  it('marks every trump in the hand, the left bower included (6.2, the owner 2026-12-08)', () => {
    renderTable(southToLead());
    expect(trumps()).toEqual(['JS', 'JC', 'AS', 'KS']);
    expect(card('AH')).not.toHaveAttribute('data-trump');
    expect(card('9D')).not.toHaveAttribute('data-trump');
  });
  it('marks no card at no trump (6.2)', () => {
    renderTable(southDecidedToLead());
    expect(codes()).toHaveLength(6);
    expect(trumps()).toEqual([]);
  });
  it.each([
    ['clubs', /^Clubs/, ['JC', 'JS']],
    ['spades', /^Spades/, ['JS', 'JC', 'AS', 'KS']],
  ])('marks the trumps of the suit picked while naming trump: %s (6.2)', (_name, suit, marked) => {
    renderTable(southMustDeclare());
    fireEvent.click(within(screen.getByTestId('centre')).getByRole('button', { name: suit }));
    expect(trumps().sort()).toEqual([...marked].sort());
  });
  it('keeps the bower word on a card in the trick (6.2)', () => {
    renderTable(playCards(southToLead(), 'JC'));
    const trick = screen.getByTestId('trick-area');
    expect(trick.querySelector('.bower')).toHaveTextContent('Left');
  });
  it('raises the cards that may be played and dims the others, not by colour alone (6.2, 6.7)', () => {
    renderTable(southMustFollow());
    expect(card('AH')).toHaveAttribute('data-state', 'playable');
    expect(card('AH')).toHaveAttribute('aria-disabled', 'false');
    for (const code of ['JS', 'JC', 'AS', 'KS', '9D']) {
      expect(card(code)).toHaveAttribute('data-state', 'dimmed');
      expect(card(code)).toHaveAttribute('aria-disabled', 'true');
    }
  });
  it('plays a card with one tap (6.2)', () => {
    const fake = renderTable(southMustFollow());
    fireEvent.click(card('AH'));
    expect(fake.sent()).toEqual([['act', play(0, 'AH')]]);
  });
  it('does not play a card that cannot be played, and says why in one line (6.2)', () => {
    const fake = renderTable(southMustFollow());
    fireEvent.click(card('AS'));
    expect(fake.sent()).toEqual([]);
    expect(screen.getByTestId('prompt')).toHaveTextContent('Hearts were led, so you must play a heart.');
  });
  it('marks the card that came from North for the rest of the hand (6.2)', () => {
    renderTable(playCards(southTookACard(), 'JC'));
    expect(card('9S')).toHaveAccessibleName('9 of spades, from North');
    expect(card('9S')).toHaveTextContent('N');
  });
});

describe('the talk at the seats (5.8 rule 6, the owner 2026-12-08)', () => {
  /** The quotations at South, West, North and East, in that order. */
  const quoted = () =>
    [0, 1, 2, 3].map((seat) => [...screen.getByTestId(`seat-${seat}`).querySelectorAll('q')].map((q) => q.textContent));
  it("shows the other team's opinion and decision as quotations at their seats", () => {
    renderTable(southToLead());
    expect(quoted()).toEqual([[], ['Maybe'], [], ["We'll play"]]);
  });
  it("shows the partner's opinion and the human's own decision the same way", () => {
    renderTable(southDecidedToLead());
    expect(turnSignals()).toEqual(['seat-0']);
    expect(quoted()).toEqual([["We'll play"], [], ['Maybe'], []]);
  });
  it('shows no quotation once the first card is led', () => {
    renderTable(midTrick());
    expect(quoted()).toEqual([[], [], [], []]);
  });
});

describe('the table (6.2)', () => {
  it('shows the score strip, the game target and the menu button', () => {
    renderTable(southToLead([14, 9]));
    expect(screen.getByTestId('score-strip')).toHaveTextContent('Us 14 · Them 9');
    expect(screen.getByText('Game to 30')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeVisible();
  });
  it.each([
    ['the human', southToLead(), 'seat-0'],
    ['a computer player', midTrick(), 'seat-2'],
  ])('shows exactly one signal of whose turn it is: %s', (_who, game, seat) => {
    renderTable(game);
    expect(turnSignals()).toEqual([seat]);
  });
  it('gives each player a fixed spot in the trick and marks the card that was led', () => {
    renderTable(midTrick());
    const trick = screen.getByTestId('trick-area');
    expect(within(trick).getByRole('img', { name: 'You: 9 of diamonds, led' })).toBeVisible();
    expect(within(trick).getByRole('img', { name: 'West: Ace of diamonds' })).toBeVisible();
    expect(trick.querySelectorAll('[data-led="true"]')).toHaveLength(1);
  });
  it('marks the winning card of a finished trick while it stays on the table', () => {
    renderTable(playCards(southToLead(), 'JC 10S 9S 9C'));
    const trick = screen.getByTestId('trick-area');
    expect(within(trick).getByRole('img', { name: 'You: Jack of clubs, left bower, led, wins' })).toHaveTextContent(
      'wins',
    );
    expect(trick.querySelectorAll('[data-wins="true"]')).toHaveLength(1);
    expect(turnSignals()).toEqual([]);
  });
});

describe('a double tap', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  /** A finger's taps count themselves in `detail`; a key press counts none. */
  const TAP = { detail: 1 };
  const SECOND_TAP = { detail: 2 };
  const centre = () => screen.getByTestId('centre');
  const three = () => within(screen.getByTestId('bid-panel')).getByRole('button', { name: '3' });
  /** The hand "Next hand" deals after handScoredByNorth: East deals, so the human is first to call. */
  const dealtByEast = () => viewFor(applyAction(handScoredByNorth(), { type: 'continue' }), 0);
  it.each([
    [
      'ends the deal',
      '6.3 step 1',
      firstToSpeak(),
      { showingDeal: { hand: 1, ms: 1500 } },
      () => centre(),
      'endDeal',
      { showingDeal: null },
    ],
    [
      'taps "Carry on"',
      '6.5',
      firstToSpeak(),
      { waitingForTap: true },
      () => screen.getByRole('button', { name: 'Carry on' }),
      'carryOn',
      { waitingForTap: false },
    ],
    [
      'carries the game on from elsewhere on the table',
      '6.5',
      firstToSpeak(),
      { waitingForTap: true },
      () => screen.getByTestId('seat-1'),
      'carryOn',
      { waitingForTap: false },
    ],
    [
      'taps "Next hand"',
      '6.4',
      handScoredByNorth(),
      {},
      () => screen.getByRole('button', { name: 'Next hand' }),
      'nextHand',
      { view: dealtByEast() },
    ],
  ])(
    'whose first tap %s makes no call with its second, which lands on the bid that tap brought up (%s)',
    (_how, _rule, game, before, first, call, after) => {
      const fake = renderTable(game, before);
      fireEvent.click(first(), TAP);
      fake.set(after);
      fireEvent.click(three(), SECOND_TAP);
      expect(fake.sent()).toEqual([[call]]);
      // Held back unseen: nothing about the panel changes, and the buttons are only marked for assistive technology.
      expect(centre()).toHaveAttribute('aria-disabled', 'true');
      act(() => vi.advanceTimersByTime(SETTLE_MS - 1));
      fireEvent.click(three(), TAP);
      expect(fake.sent()).toEqual([[call]]);
      act(() => vi.advanceTimersByTime(1));
      expect(centre()).not.toHaveAttribute('aria-disabled');
      fireEvent.click(three(), TAP);
      expect(fake.sent()).toEqual([[call], ['act', bid(0, 3)]]);
    },
  );
  // The same within a panel: its next step comes up under the finger.
  const inCentre = (name: string | RegExp) => within(centre()).getByRole('button', { name });
  it.each([
    ['"Little pepper"', '6.3 step 2', firstToSpeak(), /^Little pepper/, 'Bid little pepper', ['act', bid(0, 6)]],
    [
      'a trump',
      '6.3 step 3',
      southMustDeclare(),
      /^Spades/,
      'Bring partner along',
      ['actAll', [trump(0, 0), partner(0, 'together')]],
    ],
  ])(
    'whose first tap is on %s does not choose with its second, which lands on the step that tap brought up (%s)',
    (_on, _rule, game, first, second, choice) => {
      const fake = renderTable(game);
      fireEvent.click(inCentre(first), TAP);
      fireEvent.click(inCentre(second), SECOND_TAP);
      expect(fake.sent()).toEqual([]);
      act(() => vi.advanceTimersByTime(SETTLE_MS));
      fireEvent.click(inCentre(second), TAP);
      expect(fake.sent()).toEqual([choice]);
    },
  );
  it('never holds back a key press, since the focus does not move onto the new panel by itself (6.5, 6.7)', () => {
    const fake = renderTable(firstToSpeak(), { waitingForTap: true });
    fireEvent.click(screen.getByRole('button', { name: 'Carry on' }), { detail: 0 });
    fake.set({ waitingForTap: false });
    expect(centre()).not.toHaveAttribute('aria-disabled');
    fireEvent.click(three(), { detail: 0 });
    expect(fake.sent()).toEqual([['carryOn'], ['act', bid(0, 3)]]);
  });
});

describe('the Midnight table (Midnight)', () => {
  /** West deals, North bid 3 and East passed: South is to call. */
  const westDeals = () => run(gameFromDeal({ hands: DEAL_A, dealer: 1 }), bid(2, 3), pass(3));
  it('splits the strip score into team spans and keeps its words', () => {
    renderTable(southToLead());
    const strip = screen.getByTestId('score-strip');
    expect(strip.textContent).toMatch(/^Us 0 · Them 0/);
    expect(strip.querySelector('.score-us')).toHaveTextContent('Us 0');
    expect(strip.querySelector('.score-them')).toHaveTextContent('Them 0');
  });
  it('marks each seat with its team, the dealer with a token that is still spoken, and the notes by kind', () => {
    renderTable(westDeals());
    const west = screen.getByTestId('seat-1');
    expect(west).toHaveAttribute('data-team', 'them');
    const token = west.querySelector('.dealer-button');
    expect(token).toHaveTextContent('D');
    expect(token).toHaveAttribute('aria-hidden', 'true');
    expect(west.querySelector('.visually-hidden')).toHaveTextContent('dealer');
    const north = screen.getByTestId('seat-2');
    expect(north).toHaveAttribute('data-team', 'us');
    expect(north.querySelector('[data-note="bid"]')).toHaveTextContent('bid 3');
    expect(screen.getByTestId('seat-3').querySelector('[data-note="passed"]')).not.toBeNull();
    expect(screen.getByTestId('seat-0')).toHaveAttribute('data-team', 'us');
  });
  it('shows the trump line as a chip and a tracker that is hidden from assistive technology', () => {
    const game = midTrick();
    renderTable(game);
    const line = screen.getByTestId('trump-line');
    const tracker = line.querySelector('.tracker')!;
    expect(tracker).toHaveAttribute('aria-hidden', 'true');
    const view = viewFor(game, 0);
    expect(line.textContent!.replace(tracker.textContent!, '')).toBe(trumpLine(view));
    const slots = [...tracker.querySelectorAll('.slot')];
    expect(slots).toHaveLength(6);
    expect(slots.map((s) => s.getAttribute('data-filled'))).toEqual([
      ...Array<string>(view.tricksWon[0]).fill('us'),
      ...Array<null>(6 - view.tricksWon[0] - view.tricksWon[1]).fill(null),
      ...Array<string>(view.tricksWon[1]).fill('them'),
    ]);
  });
  it('shows no trump line and no tracker while the bids are made', () => {
    renderTable(firstToSpeak());
    expect(screen.getByTestId('trump-line')).toBeEmptyDOMElement();
  });
  it('keeps the menu button named Menu', () => {
    renderTable(southToLead());
    expect(screen.getByRole('button', { name: 'Menu' })).toBeVisible();
  });
});
