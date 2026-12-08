// src/bots/solver.test.ts
import { describe, expect, it } from 'vitest';
import {
  effectiveSuit,
  legalCards,
  nextBelow,
  parseCards,
  rngFromNumber,
  shuffle,
  trickWinnerIndex,
  type Card,
  type Seat,
  type Trump,
} from '../engine/index.ts';
import { DEAL_A } from '../engine/testkit.ts';
import { maskOf } from './bits.ts';
import { Solver } from './solver.ts';
import { mask } from './testkit.ts';

const US = 0b0101;
const THEM = 0b1010;
const solver = new Solver();
const A = DEAL_A.map(maskOf);
/** Tricks the counting seats take on a whole deal, from the first lead. */
const whole = (hands: number[], trump: Trump, sittingOut: Seat | null, counting: number, leader: Seat): number => {
  solver.setup(hands, trump, sittingOut, counting);
  return solver.best(leader, []);
};
const without = (hands: Card[][], seat: Seat, card: Card): Card[][] =>
  hands.map((h, s) => (s === seat ? h.filter((x) => x !== card) : h));

/** The same question answered slowly and plainly with the engine's own rules: every line of play is tried. */
function brute(
  hands: Card[][],
  trump: Trump,
  sittingOut: Seat | null,
  counting: Seat[],
  leader: Seat,
  trick: Card[],
): number {
  const seats = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== sittingOut);
  const from = (s: Seat) => seats.map((_, k) => seats[(seats.indexOf(s) + k) % seats.length]!);
  const go = (hs: Card[][], lead: Seat, played: Card[]): number => {
    const turn = from(lead);
    if (played.length === turn.length) {
      const winner = turn[trickWinnerIndex(played, trump)]!;
      return (counting.includes(winner) ? 1 : 0) + (hs[winner]!.length === 0 ? 0 : go(hs, winner, []));
    }
    const seat = turn[played.length]!;
    const led = played.length === 0 ? null : effectiveSuit(played[0]!, trump);
    const results = legalCards(hs[seat]!, led, trump).map((c) => go(without(hs, seat, c), lead, [...played, c]));
    return counting.includes(seat) ? Math.max(...results) : Math.min(...results);
  };
  return go(hands, leader, trick);
}

describe('the exact search', () => {
  it('agrees with a plain search of every line on 2,000 random positions', () => {
    const rng = rngFromNumber(20261207);
    const seen = { three: 0, oneSeat: 0, midTrick: 0, noTrump: 0 };
    for (let i = 0; i < 2000; i++) {
      const sittingOut = (nextBelow(rng, 2) === 0 ? null : nextBelow(rng, 4)) as Seat | null;
      const seats = ([0, 1, 2, 3] as Seat[]).filter((s) => s !== sittingOut);
      const size = 1 + nextBelow(rng, sittingOut === null ? 3 : 4); // up to three cards each with four players, four with three
      const trump = nextBelow(rng, 5) as Trump;
      const deck = Array.from({ length: 24 }, (_, c) => c);
      shuffle(rng, deck);
      let hands: Card[][] = [[], [], [], []];
      seats.forEach((s, k) => (hands[s] = deck.slice(k * size, k * size + size).sort((a, b) => a - b)));
      const leader = seats[nextBelow(rng, seats.length)]!;
      const trick: Card[] = [];
      let seat = leader;
      const legal = () => legalCards(hands[seat]!, trick.length === 0 ? null : effectiveSuit(trick[0]!, trump), trump);
      for (let k = nextBelow(rng, seats.length); k > 0; k--) {
        const options = legal(); // some seats have already played to the trick
        const c = options[nextBelow(rng, options.length)]!;
        hands = without(hands, seat, c);
        trick.push(c);
        seat = seats[(seats.indexOf(seat) + 1) % seats.length]!;
      }
      const pick = seats[nextBelow(rng, seats.length)]!;
      const counting: Seat[] = nextBelow(rng, 3) === 0 ? [pick] : seats.filter((s) => s % 2 === pick % 2);
      solver.setup(hands.map(maskOf), trump, sittingOut, maskOf(counting));
      expect(solver.best(leader, trick)).toBe(brute(hands, trump, sittingOut, counting, leader, trick));
      expect(solver.afterEach(legal(), leader, trick)).toEqual(
        legal().map((c) => brute(without(hands, seat, c), trump, sittingOut, counting, leader, [...trick, c])),
      );
      if (sittingOut !== null) seen.three++;
      if (counting.length === 1) seen.oneSeat++;
      if (trick.length > 0) seen.midTrick++;
      if (trump === 4) seen.noTrump++;
    }
    expect(Math.min(seen.three, seen.oneSeat, seen.midTrick, seen.noTrump)).toBeGreaterThanOrEqual(300);
  });

  it('solves Deal A with four players: South with partner in each suit, and at no trump under both leads', () => {
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, null, US, 0))).toEqual([5, 6, 6, 2]);
    expect([whole(A, 4, null, US, 1), whole(A, 4, null, US, 0)]).toEqual([4, 4]);
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, null, THEM, 1))).toEqual([1, 1, 1, 4]); // West bids instead
    solver.setup(A, 0, null, US);
    expect(
      solver.afterEach(
        [...DEAL_A[0]!].sort((a, b) => a - b),
        0,
        [],
      ),
    ).toEqual([5, 5, 5, 5, 5, 5]);
  });

  it('solves Deal A with three players: a partner sitting out takes no part (Review Focus 3)', () => {
    expect(([0, 1, 2, 3] as Trump[]).map((t) => whole(A, t, 2, US, 0))).toEqual([5, 3, 3, 2]); // South alone, North out
    expect([whole(A, 3, null, THEM, 3), whole(A, 3, 1, THEM, 3)]).toEqual([4, 3]); // East in clubs, with West and without
    const afterExchange = [mask('JS JC AS KS AH 9S'), A[1]!, 0, A[3]!]; // 9D out, North's 9S in
    expect(whole(afterExchange, 0, 2, US, 0)).toBe(6);
  });

  it('counts one seat alone, with its own partner playing against it', () => {
    expect([0b0001, 0b0010, 0b0100, 0b1000].map((seat) => whole(A, 0, null, seat, 0))).toEqual([5, 1, 0, 0]);
  });

  it('answers in the middle of a trick, the left bower led (Review Focus 4)', () => {
    const hands = [mask('JS AS KS AH 9D'), A[1]!, A[2]!, A[3]!]; // South has led the jack of clubs at spades
    solver.setup(hands, 0, null, US);
    expect(solver.best(0, parseCards('JC'))).toBe(5);
    expect(solver.afterEach(parseCards('10S QS'), 0, parseCards('JC'))).toEqual([5, 5]); // West must follow with a spade
  });

  it('gives the same answer when asked again, whatever was solved in between', () => {
    const first = whole(A, 1, null, US, 0);
    for (let t = 0; t < 5; t++) whole(A, t as Trump, 2, THEM, 1);
    expect(whole(A, 1, null, US, 0)).toBe(first);
  });
});
