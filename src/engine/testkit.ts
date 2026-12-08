import type { Bid } from './bids.ts';
import { parseCard, parseCards, type Card, type Trump } from './cards.ts';
import { applyAction } from './game.ts';
import { gameFromDeal } from './setup.ts';
import type { Action, GameState, Opinion, Seat, Settings } from './types.ts';

export const SEED = '000102030405060708090a0b0c0d0e0f';

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

/** Applies the actions in turn, freezing each state first so a write to it throws. The result is frozen too. */
export function run(state: GameState, ...actions: Action[]): GameState {
  let g = state;
  for (const a of actions) g = applyAction(deepFreeze(g), a);
  return deepFreeze(g);
}

export const pass = (seat: Seat): Action => ({ type: 'pass', seat });
export const bid = (seat: Seat, level: Bid): Action => ({ type: 'bid', seat, bid: level });
export const trump = (seat: Seat, t: Trump): Action => ({ type: 'trump', seat, trump: t });
export const partner = (seat: Seat, mode: 'together' | 'card'): Action => ({ type: 'partner', seat, mode });
export const discard = (seat: Seat, code: string): Action => ({ type: 'discard', seat, card: parseCard(code) });
export const handover = (seat: Seat, code: string): Action => ({ type: 'handover', seat, card: parseCard(code) });
export const opinion = (seat: Seat, o: Opinion): Action => ({ type: 'opinion', seat, opinion: o });
export const decide = (seat: Seat, play: boolean): Action => ({ type: 'decide', seat, play });
export const play = (seat: Seat, code: string): Action => ({ type: 'play', seat, card: parseCard(code) });
export const CONTINUE: Action = { type: 'continue' };

// Spades: S has J A K, W has Q 10, N has 9. Clubs: S has J, E has the other five.
export const DEAL_A: Card[][] = [
  parseCards('JS JC AS KS AH 9D'), // South
  parseCards('QS 10S KH QH AD KD'), // West
  parseCards('9S JH 10H 9H QD JD'), // North
  parseCards('AC KC QC 10C 9C 10D'), // East
];

/** Deal A with East dealing; South bids, the others pass, South names the trump. */
export function southBids(
  level: Bid,
  t: Trump,
  opts?: { settings?: Settings; human?: Seat | null; scores?: [number, number] },
): GameState {
  return run(
    gameFromDeal({ hands: DEAL_A, dealer: 3, ...opts }),
    bid(0, level),
    pass(1),
    pass(2),
    pass(3),
    trump(0, t),
  );
}

/** Plays each card in turn by whichever seat is to act, applying continue between tricks. After the last card nothing more is applied. */
export function playCards(state: GameState, codes: string): GameState {
  const cards = parseCards(codes);
  let g = state;
  cards.forEach((card, i) => {
    g = run(g, { type: 'play', seat: g.hand.toAct as Seat, card });
    if (g.hand.phase === 'trickEnd' && i < cards.length - 1) g = run(g, CONTINUE);
  });
  return g;
}

// Both lines are Deal A with spades as trump, South the bidder with partner along, South leading.
/** South and North take tricks 1, 4, 5 and 6; West takes tricks 2 and 3. */
export const LINE_4_2 = 'JC 10S 9S 9C  9D AD JD 10D  KD QD QC AH  KH 9H 10C JS  AS QS 10H KC  KS QH JH AC';
/** South and North take all six; North wins the last with the queen of diamonds. */
export const LINE_6_0 = 'JC 10S 9S 9C  JS QS 9H 10C  AS AD 10H QC  KS KD JH KC  AH KH JD AC  9D QH QD 10D';
