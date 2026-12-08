import { describe, expect, it } from 'vitest';
import { effectiveSuit, isTrump, parseCard, parseCards, strength, type Trump } from '../engine/index.ts';
import { ALL_CARDS, TABLES, cardsOf, maskOf, popcount } from './bits.ts';

describe('cards as bit masks', () => {
  it('turns cards into a mask and back, ascending', () => {
    const hand = parseCards('JS JC AS KS AH 9D');
    expect(cardsOf(maskOf(hand))).toEqual([...hand].sort((a, b) => a - b));
    expect([popcount(maskOf(hand)), popcount(ALL_CARDS), popcount(0)]).toEqual([6, 24, 0]);
  });
});

describe('the table for each trump', () => {
  it('ranks seven trumps with both bowers on top, and leaves the other suit of that colour five cards (5.3 rules 1 to 3)', () => {
    const spades = TABLES[0]!;
    expect(spades.order[0]).toEqual(parseCards('JS JC AS KS QS 10S 9S'));
    expect(spades.order[3]).toEqual(parseCards('AC KC QC 10C 9C'));
    expect(spades.order[1]).toEqual(parseCards('AH KH QH JH 10H 9H'));
    expect(cardsOf(spades.trumps)).toEqual(parseCards('9S 10S JS QS KS AS JC'));
    expect([spades.eff[parseCard('JC')], spades.suit[3]]).toEqual([0, maskOf(parseCards('AC KC QC 10C 9C'))]);
  });

  it('has no trumps and no bowers at no trump (5.3 rule 4)', () => {
    expect(TABLES[4]!.trumps).toBe(0);
    expect(TABLES[4]!.order[3]).toEqual(parseCards('AC KC QC JC 10C 9C'));
  });

  it('agrees with the engine on every card under every trump (7.4 "Its own copy of the rules")', () => {
    for (const trump of [0, 1, 2, 3, 4] as Trump[]) {
      const t = TABLES[trump]!;
      for (let c = 0; c < 24; c++) {
        expect([t.eff[c], t.str[c], ((t.trumps >>> c) & 1) === 1]).toEqual([
          effectiveSuit(c, trump),
          strength(c, trump),
          isTrump(c, trump),
        ]);
      }
    }
  });

  it('lists the trump suit first for the search', () => {
    expect(TABLES[2]!.suitsTrumpFirst).toEqual([2, 0, 1, 3]);
    expect(TABLES[4]!.suitsTrumpFirst).toEqual([0, 1, 2, 3]);
  });
});
