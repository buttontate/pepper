import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type GameState } from '../engine/index.ts';
import { decide, discard, handover, opinion, partner, play, playCards, run, trump } from '../engine/testkit.ts';
import { midTrick, southDecidedToLead, southMustDeclare, southMustFollow, southToLead } from '../app/states.ts';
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
  it('marks both bowers, in words and in the spoken name (6.2, 6.7)', () => {
    renderTable(southToLead());
    expect(card('JS')).toHaveAccessibleName('Jack of spades, right bower');
    expect(card('JS')).toHaveTextContent('Right');
    expect(card('JC')).toHaveAccessibleName('Jack of clubs, left bower');
    expect(card('JC')).toHaveTextContent('Left');
    expect(card('AH')).toHaveAccessibleName('Ace of hearts');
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
