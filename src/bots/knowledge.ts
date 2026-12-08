import type { Seat, SeatView, Trump } from '../engine/index.ts';
import { ALL_CARDS, TABLES, maskOf, popcount } from './bits.ts';
import { seatsOfTrick } from './ruleOfThumb.ts';

/** What a seat can work out about the cards it cannot see (spec 7.2). Masks are by card; lists are by seat. */
export interface Knowledge {
  seat: Seat;
  /** The seat's own cards. */
  hand: number;
  /** Cards the seat cannot place: not its own, not played, not its own discard. */
  unseen: number;
  /** How many unseen cards each seat holds. 0 for the seat itself and for a seat sitting out. */
  need: number[];
  /** How many unseen cards are out of play. */
  pile: number;
  /** The cards each seat may hold: all but the suits it has shown out of. */
  allowed: number[];
  /** The cards each seat has played this hand. */
  played: number[];
}

export function knowledgeOf(view: SeatView): Knowledge {
  const hand = maskOf(view.hand);
  const allowed = [ALL_CARDS, ALL_CARDS, ALL_CARDS, ALL_CARDS];
  const played = [0, 0, 0, 0];
  let seen = hand;
  if (view.myDiscard !== null) seen |= 1 << view.myDiscard;
  if (view.trump !== null) {
    const t = TABLES[view.trump as Trump]!;
    for (const trick of view.tricks) {
      const seats = seatsOfTrick(trick.leader, trick.cards.length, view.sittingOut);
      trick.cards.forEach((card, i) => {
        const seat = seats[i]!;
        played[seat]! |= 1 << card;
        seen |= 1 << card;
        const led = t.eff[trick.cards[0]!]!;
        if (t.eff[card] !== led) allowed[seat]! &= ~t.suit[led]!;
      });
    }
  }
  const unseen = ALL_CARDS & ~seen;
  const need = view.cardCounts.map((n, s) => (s === view.seat ? 0 : n));
  const pile = popcount(unseen) - need.reduce((a, b) => a + b, 0);
  return { seat: view.seat, hand, unseen, need, pile, allowed, played };
}
