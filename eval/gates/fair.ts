import {
  applyAction,
  decisionSeed,
  newGame,
  nextBelow,
  rngFromNumber,
  rngFromSeed,
  shuffle,
  viewFor,
  type Action,
  type Card,
  type GameState,
  type Phase,
  type RngState,
  type Seat,
} from '../../src/engine/index.ts';
import { ruleOfThumb } from '../../src/bots/ruleOfThumb.ts';
import { simulation } from '../players.ts';
import { gateSeed } from '../seeds.ts';
import { COMBOS } from './search.ts';

/** The eight kinds of decision (spec 7.1), by the phase in which each is made. */
export const KINDS: Phase[] = ['bidding', 'trump', 'partner', 'discard', 'handover', 'opinion', 'decision', 'play'];

const CONTINUE: Action = { type: 'continue' };

/**
 * Position i of gate 2: a decision of kind KINDS[i % 8] with more than one legal action, reached by version 1
 * playing every seat. For a discard or a hand-over the bidder is made to take a card.
 */
export function fairPosition(i: number): GameState {
  const seed = gateSeed('fair', i);
  const rng = rngFromSeed(seed);
  const kind = KINDS[i % 8]!;
  const settings = COMBOS[nextBelow(rng, 4)]!;
  const human = nextBelow(rng, 2) === 0 ? 0 : null;
  let skip = kind === 'play' ? nextBelow(rng, 12) : kind === 'bidding' ? nextBelow(rng, 4) : 0;
  let g = newGame({ seed, settings, human });
  for (;;) {
    if (g.hand.phase === 'gameOver') throw new Error(`fair position ${i}: the game ended first`);
    const seat = g.hand.toAct;
    if (seat === null) {
      g = applyAction(g, CONTINUE);
      continue;
    }
    const view = viewFor(g, seat);
    if (g.hand.phase === kind && view.legal.length > 1 && skip-- === 0) return g;
    const takeCard = g.hand.phase === 'partner' && (kind === 'discard' || kind === 'handover');
    g = applyAction(g, takeCard ? { type: 'partner', seat, mode: 'card' } : ruleOfThumb(view));
  }
}

/** The same position with every card `seat` cannot see moved at random among the places such a card can be. */
export function rearranged(g: GameState, seat: Seat, rng: RngState): GameState {
  const out = structuredClone(g);
  const h = out.hand;
  const hiddenDiscard = h.discard !== null && seat !== h.bidder;
  const pool: Card[] = [...h.setAside];
  h.hands.forEach((cards, s) => {
    if (s !== seat) pool.push(...cards);
  });
  if (hiddenDiscard) pool.push(h.discard as Card);
  shuffle(rng, pool);
  const take = (n: number): Card[] => pool.splice(0, n).sort((a, b) => a - b);
  h.hands = h.hands.map((cards, s) => (s === seat ? cards : take(cards.length)));
  h.setAside = take(h.setAside.length);
  if (hiddenDiscard) h.discard = pool[0]!;
  if (h.handedOver !== null && seat !== h.bidder && seat !== ((h.bidder as Seat) + 2) % 4) {
    const bidderHand = h.hands[h.bidder as Seat]!;
    if (bidderHand.length > 0) h.handedOver = bidderHand[nextBelow(rng, bidderHand.length)]!;
  }
  return out;
}

const decide = simulation();

/** Spec 7.5 gate 2 for position i: the same view and the same decision after the hidden cards are rearranged. */
export function checkFair(i: number): { sameView: boolean; sameDecision: boolean; moved: boolean } {
  const g = fairPosition(i);
  const seat = g.hand.toAct as Seat;
  const other = rearranged(g, seat, rngFromNumber(i));
  const view = viewFor(g, seat);
  const otherView = viewFor(other, seat);
  return {
    sameView: JSON.stringify(otherView) === JSON.stringify(view),
    sameDecision:
      JSON.stringify(decide(otherView, decisionSeed(other, seat))) ===
      JSON.stringify(decide(view, decisionSeed(g, seat))),
    moved: JSON.stringify(other.hand) !== JSON.stringify(g.hand),
  };
}
