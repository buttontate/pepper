import { describe, expect, it } from 'vitest';
import type { Trump } from '../engine/index.ts';
import { bestTrump, count2 } from './count.ts';
import { VECTORS, mask } from './testkit.ts';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];
const S = 0,
  NT = 4;

describe('the hand count (7.3), in halves', () => {
  it.each(VECTORS)('counts %s for each trump under both no-trump leads', (hand, left, bidder) => {
    expect(TRUMPS.map((t) => count2(mask(hand), t, false))).toEqual(left);
    expect(TRUMPS.map((t) => count2(mask(hand), t, true))).toEqual(bidder);
  });

  it('counts 1 for each trump in unbroken order from the right bower down', () => {
    expect(count2(mask('JS JC AS KS QS 10S'), S, false)).toBe(12);
    expect(count2(mask('JS AS KS 9H 10H 9D'), S, false)).toBe(5); // the run stops at the missing left bower: 1 + 1 + 1/2
  });

  it('counts the left bower and the ace of trump 1 only with three or more trumps, and any other trump 1/2', () => {
    expect(count2(mask('JC 10S 9S 9H 10H 9D'), S, false)).toBe(4);
    expect(count2(mask('AS 10S 9S 9H 10H 9D'), S, false)).toBe(4);
    expect(count2(mask('JC 9S 9H 10H 9D 10D'), S, false)).toBe(1); // 1/2 + 1/2, less 1/2 for being a trump short
    expect(count2(mask('AS 9S 9H 10H 9D 10D'), S, false)).toBe(1);
  });

  it('counts an outside ace 1 in a suit of at most two cards, else 1/2, and a king 1/2 beside its ace', () => {
    expect(count2(mask('9S 10S QS AH 9H 9D'), S, false)).toBe(5);
    expect(count2(mask('9S 10S QS AH 10H 9H'), S, false)).toBe(4);
    expect(count2(mask('9S 10S QS AH KH 9D'), S, false)).toBe(6);
    expect(count2(mask('9S 10S QS KH QH 9D'), S, false)).toBe(3);
    expect(count2(mask('9S 10S QS AC KC JC'), S, false)).toBe(8); // the left bower is a trump, not a third club
  });

  it('takes off 1/2 for each trump short of three', () => {
    expect(count2(mask('9H 10H QH 9D 10D QD'), S, false)).toBe(-3);
  });

  it('counts only aces at no trump when the left of the bidder leads, and kings and queens too when the bidder leads', () => {
    expect(count2(mask('AS AH AD AC 9S 9H'), NT, false)).toBe(8);
    expect([count2(mask('AS KS QS 9H 10H 9D'), NT, false), count2(mask('AS KS QS 9H 10H 9D'), NT, true)]).toEqual([
      2, 5,
    ]);
    expect([count2(mask('KS 9S KH 9D 10D QD'), NT, false), count2(mask('KS 9S KH 9D 10D QD'), NT, true)]).toEqual([
      0, 1,
    ]);
    expect(count2(mask('AS QS 9S 9H 10H 9D'), NT, true)).toBe(2); // a queen needs both the ace and the king
  });
});

describe('the best trump (7.3 "Trump")', () => {
  it.each(VECTORS)('names the right trump for %s', (hand, left, bidder, _calls, trump, _callB, trumpB) => {
    expect(bestTrump(mask(hand), false)).toEqual({ trump, count2: Math.max(...left) });
    expect(bestTrump(mask(hand), true)).toEqual({ trump: trumpB, count2: Math.max(...bidder) });
  });

  it('settles equal counts in the order spades, hearts, diamonds, clubs, no trump', () => {
    expect(bestTrump(mask('JS AS 9H 10H QD KC'), false)).toEqual({ trump: 1, count2: 3 }); // hearts and clubs both count 3
    expect(bestTrump(mask('JC AC KC AS KS 9H'), false)).toEqual({ trump: 0, count2: 8 }); // spades and clubs both count 8
  });
});
