import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { gameFromDeal } from '../engine/index.ts';
import { DEAL_A } from '../engine/testkit.ts';
import { firstToSpeak } from '../app/states.ts';
import { renderTable } from './testkit.tsx';

/** The first hand's deal, at Normal speed. */
const DEALING = { showingDeal: { hand: 1, ms: 1500 } };
/** Deal A with South dealing: West is first to call. */
const southDeals = () => gameFromDeal({ hands: DEAL_A, dealer: 0 });
const handCards = () => within(screen.getByTestId('hand')).getAllByRole('button');
const layer = () => screen.queryByTestId('deal-layer');
const arriving = () => document.querySelectorAll('[data-dealing]');
const turnSignals = () =>
  [...document.querySelectorAll('[data-turn="true"]')].map((el) => el.getAttribute('data-testid'));

describe('the deal, shown at the table (6.3 step 1)', () => {
  it('draws the pack and 24 flying cards, hidden from speech, while the deal is shown (6.3 step 1)', () => {
    renderTable(firstToSpeak(), DEALING);
    const shown = screen.getByTestId('deal-layer');
    expect(shown).toHaveAttribute('aria-hidden', 'true');
    expect(shown.querySelectorAll('[data-flight]')).toHaveLength(24);
    expect([...shown.querySelectorAll('[data-flight]')].map((el) => el.getAttribute('data-flight'))).toEqual(
      Array.from({ length: 24 }, (_, i) => String(i)),
    );
    // Decoration only: nothing in it can be tapped, named or checked as a region of the table.
    expect(shown.querySelectorAll('button, [role], [data-region], [data-testid]')).toHaveLength(0);
  });
  it.each([
    ['East', firstToSpeak, 'East deals.'],
    ['the human', southDeals, 'You deal.'],
  ])("says who deals (%s), and shows no panel even when it is the human's call (6.3 step 1)", (_who, game, line) => {
    renderTable(game(), DEALING);
    expect(screen.getByTestId('prompt')).toHaveTextContent(line);
    expect(screen.queryByTestId('bid-panel')).toBeNull();
    expect(screen.getByTestId('centre')).toBeEmptyDOMElement();
  });
  it("marks the human's six cards and the backs at the seats as arriving (6.3 step 1)", () => {
    renderTable(firstToSpeak(), DEALING);
    expect(handCards().map((card) => card.getAttribute('data-dealing'))).toEqual(Array(6).fill('true'));
    for (const seat of [1, 2, 3]) {
      const backs = screen.getByTestId(`seat-${seat}`).querySelectorAll('.back');
      expect([...backs].map((back) => back.getAttribute('data-dealing'))).toEqual(Array(6).fill('true'));
    }
    // The k-th card dealt to the human lands in the k-th place from the left.
    const lands = handCards().map((card) => parseFloat(card.style.getPropertyValue('--lands')));
    lands.slice(1).forEach((at, k) => expect(at).toBeGreaterThan(lands[k]!));
  });
  it('ends the deal on a tap on the table, but not on a tap on the score strip or the menu (6.3 step 1)', () => {
    const fake = renderTable(firstToSpeak(), DEALING);
    fireEvent.click(screen.getByText('Game to 30'));
    fireEvent.click(screen.getByTestId('score-strip'));
    fireEvent.click(screen.getByTestId('menu-button'));
    expect(fake.sent()).toEqual([]);
    fireEvent.click(screen.getByTestId('centre'));
    expect(fake.sent()).toEqual([['endDeal']]);
  });
  it('is the ordinary table once the deal ends: no layer, no arriving marks, the bidding panel back (6.3 step 1)', () => {
    const fake = renderTable(firstToSpeak(), DEALING);
    fake.set({ showingDeal: null });
    expect(layer()).toBeNull();
    expect(arriving()).toHaveLength(0);
    expect(handCards().map((card) => card.style.length)).toEqual(Array(6).fill(0));
    expect(screen.getByTestId('bid-panel')).toBeVisible();
    expect(screen.getByTestId('prompt')).toHaveTextContent('Your call.');
  });
  it.each([
    ['the human', firstToSpeak, 'seat-0'],
    ['West', southDeals, 'seat-1'],
  ])('marks no turn while the deal is shown, and %s to call once it ends (6.3 step 1, 6.2)', (_who, game, seat) => {
    const fake = renderTable(game(), DEALING);
    expect(turnSignals()).toEqual([]);
    fake.set({ showingDeal: null });
    expect(turnSignals()).toEqual([seat]);
  });
  it('ignores a deal meant for another hand, and one while a tap is awaited', () => {
    const fake = renderTable(firstToSpeak(), { showingDeal: { hand: 2, ms: 1500 } });
    expect(layer()).toBeNull();
    expect(arriving()).toHaveLength(0);
    expect(screen.getByTestId('prompt')).toHaveTextContent('Your call.');
    fake.set({ showingDeal: { hand: 1, ms: 1500 }, waitingForTap: true });
    expect(layer()).toBeNull();
    expect(arriving()).toHaveLength(0);
    expect(screen.getByTestId('carry-on')).toBeVisible();
  });
});
