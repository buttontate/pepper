import {
  applyAction,
  legalActions,
  newGame,
  nextBelow,
  rngFromSeed,
  scoreHand,
  type Action,
  type Bid,
  type GameState,
  type Seat,
  type Settings,
  type Trump,
} from '../../src/engine/index.ts';
import { maskOf } from '../../src/bots/bits.ts';
import { firstLeader } from '../../src/bots/simulation.ts';
import { Solver } from '../../src/bots/solver.ts';
import { gateSeed } from '../seeds.ts';

export const COMBOS: Settings[] = [
  { lowestBid: 3, noTrumpLead: 'left' },
  { lowestBid: 3, noTrumpLead: 'bidder' },
  { lowestBid: 1, noTrumpLead: 'left' },
  { lowestBid: 1, noTrumpLead: 'bidder' },
];

const CONTINUE: Action = { type: 'continue' };
const solver = new Solver();

/** Position i of gate 3: a hand in play, reached by random legal choices drawn from the gate's i-th seed. */
export function searchPosition(i: number): GameState {
  const seed = gateSeed('search', i);
  const rng = rngFromSeed(seed);
  const settings = COMBOS[i % 4]!;
  let g = newGame({ seed, settings, human: null });
  const bidder = nextBelow(rng, 4) as Seat;
  const levels: Bid[] = settings.lowestBid === 1 ? [1, 2, 3, 4, 5, 6, 7] : [3, 4, 5, 6, 7];
  const level = levels[nextBelow(rng, levels.length)]!;
  const suits: Trump[] = [0, 1, 2, 3, 4, 4]; // no trump twice, so that it is common enough
  const trump = suits[nextBelow(rng, suits.length)]!;
  const cards = nextBelow(rng, 16); // how many cards are played before the position
  while (g.hand.phase !== 'play') {
    const seat = g.hand.toAct as Seat;
    const options = legalActions(g);
    let action: Action;
    if (g.hand.phase === 'bidding')
      action = seat === bidder ? { type: 'bid', seat, bid: level } : { type: 'pass', seat };
    else if (g.hand.phase === 'trump') action = { type: 'trump', seat, trump };
    else if (g.hand.phase === 'decision') action = { type: 'decide', seat, play: true };
    else action = options[nextBelow(rng, options.length)]!;
    g = applyAction(g, action);
  }
  for (let n = 0; n < cards; n++) {
    const options = legalActions(g);
    let next = applyAction(g, options[nextBelow(rng, options.length)]!);
    if (next.hand.phase === 'trickEnd') next = applyAction(next, CONTINUE);
    if (next.hand.phase !== 'play') break; // the hand would be over: stop one card earlier
    g = next;
  }
  return g;
}

export interface SearchCheck {
  ok: boolean;
  players: 3 | 4;
  trump: Trump;
  bid: Bid;
  lead: 'left' | 'bidder';
  /** The position is the first lead of the hand, where the search's own first leader (firstLeader) was checked against the engine's. */
  firstLead: boolean;
  /** Tricks the search says the bidding side ends the hand with. */
  predicted: number;
  tricks: [number, number];
  points: [number, number];
}

/**
 * Plays the search's own best line for every seat through the engine and compares the result (spec 7.5 gate 3). At the
 * first lead of a hand it also compares the search's first leader with the engine's.
 */
export function checkSearch(start: GameState): SearchCheck {
  const h = start.hand;
  const trump = h.trump as Trump;
  const bid = h.bid as Bid;
  const side = (h.bidder as Seat) % 2;
  const counting = side === 0 ? 0b0101 : 0b1010;
  const setup = (g: GameState) => solver.setup(g.hand.hands.map(maskOf), trump, g.hand.sittingOut, counting);
  const trick = h.tricks[h.tricks.length - 1]!;
  setup(start);
  const predicted = h.tricksWon[side]! + solver.best(trick.leader, trick.cards);
  let g = start;
  while (g.hand.phase !== 'handEnd') {
    if (g.hand.toAct === null) {
      g = applyAction(g, CONTINUE);
      continue;
    }
    const seat = g.hand.toAct;
    const options = legalActions(g);
    const now = g.hand.tricks[g.hand.tricks.length - 1]!;
    setup(g);
    const after = solver.afterEach(
      options.map((a) => (a as { card: number }).card),
      now.leader,
      now.cards,
    );
    const want = seat % 2 === side ? Math.max(...after) : Math.min(...after);
    g = applyAction(g, options[after.indexOf(want)]!);
  }
  const result = g.hand.result!;
  const expected = scoreHand({ bid, letGo: false, bidderTricks: predicted, otherTricks: 6 - predicted });
  const points: [number, number] = side === 0 ? [expected.bidding, expected.other] : [expected.other, expected.bidding];
  const pepper = bid >= 6;
  const tricksAgree =
    pepper && predicted < 6
      ? result.tricks[side]! < 6
      : result.tricks[side] === predicted && result.tricks[1 - side] === 6 - predicted;
  const firstLead = h.tricks.length === 1 && trick.cards.length === 0;
  const leaderAgrees = !firstLead || firstLeader(h.bidder as Seat, trump, h.settings.noTrumpLead) === trick.leader;
  const ok = leaderAgrees && tricksAgree && result.points[0] === points[0] && result.points[1] === points[1];
  return {
    ok,
    players: h.sittingOut === null ? 4 : 3,
    trump,
    bid,
    lead: h.settings.noTrumpLead,
    firstLead,
    predicted,
    tricks: result.tricks,
    points: result.points,
  };
}
