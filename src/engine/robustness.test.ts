// src/engine/robustness.test.ts
import { describe, expect, it } from 'vitest';
import {
  type GameState,
  type Settings,
  applyAction,
  bidValue,
  isPepper,
  legalActions,
  newGame,
  nextBelow,
  rngFromNumber,
  tricksPromised,
  viewFor,
} from './index.ts';
import { deepFreeze } from './testkit.ts';

const seedOf = (n: number) => n.toString(16).padStart(32, '0');
const COMBOS: Settings[] = [
  { lowestBid: 3, noTrumpLead: 'left' },
  { lowestBid: 3, noTrumpLead: 'bidder' },
  { lowestBid: 1, noTrumpLead: 'left' },
  { lowestBid: 1, noTrumpLead: 'bidder' },
];

/** The points table of spec 5.10, written a second time so the engine is not checked against itself. */
function expectedPoints(g: GameState): [number, number] {
  const r = g.hand.result!;
  const value = bidValue(r.bid);
  const side = r.bidder % 2;
  const mine = r.tricks[side]!,
    theirs = r.tricks[1 - side]!;
  let bidding: number, other: number;
  if (r.letGo) [bidding, other] = [value, 0];
  else if (isPepper(r.bid)) [bidding, other] = mine === 6 ? [value, -value] : [-value, value];
  else if (mine >= tricksPromised(r.bid)) [bidding, other] = [value, theirs === 0 ? -value : theirs];
  else [bidding, other] = [-value, theirs];
  return side === 0 ? [bidding, other] : [other, bidding];
}

function checkCards(g: GameState): void {
  const h = g.hand;
  const all = [
    ...h.hands.flat(),
    ...h.setAside,
    ...h.tricks.flatMap((t) => t.cards),
    ...(h.discard === null ? [] : [h.discard]),
  ];
  expect(all.sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
  const playing = h.sittingOut === null ? 4 : 3;
  for (const t of h.tricks) if (t.winner !== null) expect(t.cards).toHaveLength(playing);
}

/** Plays games by random legal actions, one after another, until `hands` hands have been played. A hand that is let go is checked like any other but not counted. */
function playRandomHands(
  hands: number,
  settings: Settings,
  firstSeed: number,
  each: (before: GameState, after: GameState) => void,
): void {
  const pick = rngFromNumber(firstSeed);
  let finished = 0;
  for (let n = firstSeed; finished < hands; n++) {
    let g = newGame({ seed: seedOf(n), settings, human: n % 2 === 0 ? 0 : null });
    while (g.hand.phase !== 'gameOver' && finished < hands) {
      const options = legalActions(g);
      const after = applyAction(deepFreeze(g), options[nextBelow(pick, options.length)]!);
      each(g, after);
      if (after.hand.phase === 'handEnd' && g.hand.phase !== 'handEnd' && !after.hand.result!.letGo) finished++;
      g = after;
    }
  }
}

/** One game by random legal actions: every state from the first, for at most `steps` actions. */
function randomWalk(seed: string, steps: number): GameState[] {
  const pick = rngFromNumber(1);
  const states = [newGame({ seed, settings: COMBOS[2]!, human: 0 })];
  for (let i = 0; i < steps; i++) {
    const g = states[states.length - 1]!;
    const options = legalActions(g);
    if (options.length === 0) break;
    states.push(applyAction(g, options[nextBelow(pick, options.length)]!));
  }
  return states;
}

describe('ten thousand hands of random legal actions (11.1 item 2)', () => {
  it.each(COMBOS)('finish without error under %o', { timeout: 120_000 }, (settings) => {
    playRandomHands(2500, settings, 1000 * (COMBOS.indexOf(settings) + 1), (before, after) => {
      checkCards(after);
      expect(after.turn).toBe(before.turn + 1); // every action counts, "continue" too
      if (after.hand.phase === 'handEnd' && before.hand.phase !== 'handEnd') {
        const r = after.hand.result!;
        const won: [number, number] = [0, 0]; // each side's tricks, counted again from the tricks themselves
        for (const t of after.hand.tricks) won[t.winner! % 2]!++;
        expect(r.tricks).toEqual(won);
        expect(r.points).toEqual(expectedPoints(after));
        expect(after.scores).toEqual([before.scores[0] + r.points[0], before.scores[1] + r.points[1]]);
        const [us, them] = after.scores;
        expect(after.winner).toBe((us >= 30 || them >= 30) && us !== them ? (us > them ? 0 : 1) : null);
        const played = r.tricks[0] + r.tricks[1];
        expect(played).toBe(r.letGo ? 0 : r.stoppedEarly ? after.hand.tricks.length : 6);
        expect(r.stoppedEarly).toBe(!r.letGo && after.hand.tricks.length < 6); // a pepper set on the sixth trick did not stop early
        if (!r.letGo) {
          after.hand.hands.forEach((hand, seat) =>
            expect(hand).toHaveLength(seat === after.hand.sittingOut ? 0 : 6 - played),
          );
        }
      }
      for (const seat of [0, 1, 2, 3] as const) {
        expect(viewFor(after, seat).legal.every((a) => a.type !== 'continue' && a.seat === seat)).toBe(true);
      }
    });
  });
});

describe('determinism and saving (8.2, 11.1 item 3)', () => {
  it('plays the same game from the same seed and the same actions', () => {
    expect(randomWalk(seedOf(7), 600)).toEqual(randomWalk(seedOf(7), 600));
    expect(randomWalk(seedOf(8), 600)).not.toEqual(randomWalk(seedOf(7), 600));
  });

  it('continues identically after a save and reload at any step', () => {
    const states = randomWalk(seedOf(99), 600);
    const pick = rngFromNumber(1); // the same choices as the walk made
    for (let i = 0; i + 1 < states.length; i++) {
      const reloaded = JSON.parse(JSON.stringify(states[i])) as GameState;
      expect(reloaded).toEqual(states[i]);
      const options = legalActions(reloaded);
      expect(applyAction(reloaded, options[nextBelow(pick, options.length)]!)).toEqual(states[i + 1]);
    }
  });
});
