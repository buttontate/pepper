import { describe, expect, it } from 'vitest';
import { BIG_PEPPER, LITTLE_PEPPER, bidValue, isPepper, tricksPromised, type Bid } from './bids.ts';
import { gameWinner, scoreHand } from './scoring.ts';

// [example, bidder is on Us, bid, let go, bidder's tricks, other team's tricks, Us, Them]
const EXAMPLES: [number, boolean, Bid, boolean, number, number, number, number][] = [
  [1, true, 4, false, 5, 1, 4, 1],
  [2, true, 4, false, 4, 2, 4, 2],
  [3, true, 4, false, 6, 0, 4, -4],
  [4, true, 4, false, 3, 3, -4, 3],
  [5, false, 3, false, 2, 4, 4, -3],
  [6, true, 5, true, 0, 0, 5, 0],
  [7, true, LITTLE_PEPPER, false, 6, 0, 7, -7],
  [8, true, LITTLE_PEPPER, false, 2, 1, -7, 7],
  [9, false, BIG_PEPPER, false, 6, 0, -14, 14],
  [10, false, BIG_PEPPER, false, 0, 1, 14, -14],
  [11, false, BIG_PEPPER, true, 0, 0, 0, 14],
  [12, false, 3, false, 6, 0, -3, 3],
  [13, true, 3, false, 3, 3, 3, 3],
  [14, false, 4, true, 0, 0, 0, 4],
  [15, false, BIG_PEPPER, false, 6, 0, -14, 14],
  [16, true, LITTLE_PEPPER, true, 0, 0, 7, 0],
  [17, false, 3, false, 0, 6, 6, -3],
];

describe('scoring', () => {
  it.each(EXAMPLES)(
    'worked example %i (5.10)',
    (_n, us, bid, letGo, bidderTricks, otherTricks, usPoints, themPoints) => {
      const { bidding, other } = scoreHand({ bid, letGo, bidderTricks, otherTricks });
      expect(us ? [bidding, other] : [other, bidding]).toEqual([usPoints, themPoints]);
    },
  );

  it('gives every bid its value and promise (5.1, 5.5 rule 2)', () => {
    const bids: Bid[] = [1, 2, 3, 4, 5, LITTLE_PEPPER, BIG_PEPPER];
    expect(bids.map(bidValue)).toEqual([1, 2, 3, 4, 5, 7, 14]);
    expect(bids.map(tricksPromised)).toEqual([1, 2, 3, 4, 5, 6, 6]);
    expect(bids.map(isPepper)).toEqual([false, false, false, false, false, true, true]);
  });

  it('scores nothing extra for tricks beyond the bid (5.10)', () => {
    expect(scoreHand({ bid: 1, letGo: false, bidderTricks: 5, otherTricks: 1 })).toEqual({ bidding: 1, other: 1 });
  });

  it('ends the game at 30 or more only when the scores differ (5.11)', () => {
    expect(gameWinner([29, 12])).toBeNull();
    expect(gameWinner([30, 12])).toBe(0);
    expect(gameWinner([12, 34])).toBe(1);
    expect(gameWinner([33, 31])).toBe(0);
    expect(gameWinner([31, 31])).toBeNull();
    expect(gameWinner([-45, 30])).toBe(1);
    expect(gameWinner([-45, 29])).toBeNull();
  });
});
