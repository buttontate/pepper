import type { Card } from './cards.ts';
import { DEFAULT_SETTINGS, freshHand, newGame } from './game.ts';
import { dealHands, nextBelow, rngFromSeed } from './rng.ts';
import { gameWinner } from './scoring.ts';
import type { GameState, HandResult, Seat, Settings } from './types.ts';

const DEFAULT_SEED = '000102030405060708090a0b0c0d0e0f';

/** A new game whose first hand has exactly these cards and this dealer. */
export function gameFromDeal(opts: {
  hands: Card[][];
  dealer: Seat;
  settings?: Settings;
  human?: Seat | null;
  scores?: [number, number];
  seed?: string;
}): GameState {
  const all = opts.hands.flat().sort((a, b) => a - b);
  if (opts.hands.length !== 4 || opts.hands.some((h) => h.length !== 6) || all.some((c, i) => c !== i)) {
    throw new Error('A deal is four hands of six that together hold each of the 24 cards once');
  }
  const settings = opts.settings ?? DEFAULT_SETTINGS;
  const g = newGame({ seed: opts.seed ?? DEFAULT_SEED, settings, human: opts.human === undefined ? 0 : opts.human });
  const hands = opts.hands.map((h) => [...h].sort((a, b) => a - b));
  return {
    ...g,
    scores: opts.scores ? [opts.scores[0], opts.scores[1]] : [0, 0],
    hand: freshHand(1, opts.dealer, settings, hands),
  };
}

/** A game picked up from its score sheet: the hand is dealt afresh from the seed, as a new game would deal it (9.4). */
export function gameFromScores(opts: {
  seed: string;
  settings: Settings;
  human: Seat | null;
  scores: [number, number];
  history: HandResult[];
  dealer: Seat;
  handNumber: number;
}): GameState {
  if (gameWinner(opts.scores) !== null) throw new Error('These scores already decide the game');
  const rng = rngFromSeed(opts.seed);
  nextBelow(rng, 4); // the dealer draw of a new game, thrown away
  const hands = dealHands(rng);
  return {
    seed: opts.seed,
    rng,
    human: opts.human,
    settings: { ...opts.settings },
    scores: [opts.scores[0], opts.scores[1]],
    turn: 0,
    hand: freshHand(opts.handNumber, opts.dealer, opts.settings, hands),
    history: [...opts.history],
    winner: null,
  };
}
