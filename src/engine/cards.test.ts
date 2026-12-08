import { describe, expect, it } from 'vitest';
import {
  NO_TRUMP,
  cardCode,
  effectiveSuit,
  isLeftBower,
  isRightBower,
  isTrump,
  parseCard,
  parseCards,
  rankOf,
  sortHand,
  strength,
  suitOf,
} from './cards.ts';

const S = 0,
  H = 1,
  D = 2,
  C = 3;
const falling = (xs: number[]) => xs.every((x, i) => i === 0 || x < (xs[i - 1] as number));

describe('cards', () => {
  it('numbers the 24 cards suit * 6 + rank and reads their codes (5.2 rule 3)', () => {
    expect(parseCard('9S')).toBe(0);
    expect(parseCard('AS')).toBe(5);
    expect(parseCard('10H')).toBe(7);
    expect(parseCard('JC')).toBe(20);
    expect(parseCard('AC')).toBe(23);
    const all = Array.from({ length: 24 }, (_, c) => c);
    expect(all.map((c) => parseCard(cardCode(c)))).toEqual(all);
    expect(suitOf(20)).toBe(C);
    expect(rankOf(20)).toBe(2);
    for (const bad of ['1S', 'JX', '', 'js', '11H']) expect(() => parseCard(bad)).toThrow();
    expect(parseCards('JS  AS 9H')).toEqual([2, 5, 6]);
  });

  it('ranks the seven trumps: right bower, left bower, A, K, Q, 10, 9 (5.3 rule 1)', () => {
    const trumps = parseCards('JS JC AS KS QS 10S 9S');
    expect(falling(trumps.map((c) => strength(c, S)))).toBe(true);
    expect(trumps.every((c) => isTrump(c, S))).toBe(true);
    expect(isRightBower(parseCard('JS'), S)).toBe(true);
    expect(Array.from({ length: 24 }, (_, c) => c).filter((c) => isTrump(c, S))).toHaveLength(7);
  });

  it('makes the left bower a trump and not a card of its printed suit (5.3 rules 2 and 5)', () => {
    expect(isLeftBower(parseCard('JC'), S)).toBe(true);
    expect(isLeftBower(parseCard('JS'), C)).toBe(true);
    expect(isLeftBower(parseCard('JD'), H)).toBe(true);
    expect(isLeftBower(parseCard('JH'), D)).toBe(true);
    expect(isLeftBower(parseCard('JH'), S)).toBe(false);
    expect(effectiveSuit(parseCard('JC'), S)).toBe(S);
    expect(effectiveSuit(parseCard('JC'), H)).toBe(C);
    expect(effectiveSuit(parseCard('KC'), S)).toBe(C);
  });

  it('ranks the other suits A, K, Q, J, 10, 9 and lets any trump beat them (5.3 rule 3)', () => {
    expect(falling(parseCards('AH KH QH JH 10H 9H').map((c) => strength(c, S)))).toBe(true);
    expect(falling(parseCards('AC KC QC 10C 9C').map((c) => strength(c, S)))).toBe(true);
    expect(strength(parseCard('9S'), S)).toBeGreaterThan(strength(parseCard('AH'), S));
  });

  it('has no bowers at no trump (5.3 rule 4)', () => {
    expect(Array.from({ length: 24 }, (_, c) => c).some((c) => isTrump(c, NO_TRUMP))).toBe(false);
    expect(isLeftBower(parseCard('JC'), NO_TRUMP)).toBe(false);
    expect(effectiveSuit(parseCard('JC'), NO_TRUMP)).toBe(C);
    expect(falling(parseCards('AS KS QS JS 10S 9S').map((c) => strength(c, NO_TRUMP)))).toBe(true);
  });

  it('sorts a hand with trumps first and the left bower among them (6.2)', () => {
    const hand = parseCards('9H AC JC QH KS JS');
    expect(sortHand(hand, S).map(cardCode)).toEqual(['JS', 'JC', 'KS', 'QH', '9H', 'AC']);
    expect(sortHand(hand, null).map(cardCode)).toEqual(['KS', 'JS', 'QH', '9H', 'AC', 'JC']);
    expect(sortHand(hand, NO_TRUMP).map(cardCode)).toEqual(['KS', 'JS', 'QH', '9H', 'AC', 'JC']);
    expect(hand.map(cardCode)).toEqual(['9H', 'AC', 'JC', 'QH', 'KS', 'JS']);
  });
});
