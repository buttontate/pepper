import { describe, expect, it } from 'vitest';
import { gameFromDeal, viewFor } from '../engine/index.ts';
import {
  CONTINUE,
  DEAL_A,
  decide,
  discard,
  handover,
  opinion,
  partner,
  play,
  playCards,
  run,
  southBids,
} from '../engine/testkit.ts';
import { ALL_CARDS, popcount } from './bits.ts';
import { knowledgeOf } from './knowledge.ts';
import { mask } from './testkit.ts';

/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
const SPADES_AS_TRUMP = mask('JS JC AS KS QS 10S 9S');

describe('what a seat can know (7.2)', () => {
  it('starts from its own hand and the count of every other', () => {
    const k = knowledgeOf(viewFor(table(), 1));
    expect([k.seat, k.hand, k.unseen]).toEqual([
      1,
      mask('QS 10S KH QH AD KD'),
      ALL_CARDS & ~mask('QS 10S KH QH AD KD'),
    ]);
    expect([k.need, k.pile, k.played]).toEqual([[6, 0, 6, 6], 0, [0, 0, 0, 0]]);
    expect(k.allowed).toEqual([ALL_CARDS, ALL_CARDS, ALL_CARDS, ALL_CARDS]);
  });

  it('works before trump is named', () => {
    const k = knowledgeOf(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 3));
    expect([popcount(k.unseen), k.need, k.pile]).toEqual([18, [6, 6, 6, 0], 0]);
  });

  it('marks a seat that does not follow as out of that suit, the left bower counting as a trump (Review Focus 4)', () => {
    const g = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C')); // the left bower led; East has no spade
    const k = knowledgeOf(viewFor(g, 1));
    expect(k.allowed).toEqual([ALL_CARDS, ALL_CARDS, ALL_CARDS, ALL_CARDS & ~SPADES_AS_TRUMP]);
    expect(k.played).toEqual([mask('JC'), mask('10S'), mask('9S'), mask('9C')]);
    expect([k.unseen, k.need]).toEqual([ALL_CARDS & ~mask('QS 10S KH QH AD KD JC 9S 9C'), [5, 0, 5, 5]]);
  });

  it('reads a trick in progress', () => {
    const g = run(
      table(),
      play(0, 'JC'),
      play(1, '10S'),
      play(2, '9S'),
      play(3, '9C'),
      CONTINUE,
      play(0, '9D'),
      play(1, 'AD'),
    );
    const k = knowledgeOf(viewFor(g, 2));
    expect([k.need, popcount(k.unseen)]).toEqual([[4, 4, 0, 5], 13]);
    expect(k.allowed[3]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP);
  });

  it('notes a seat that throws a plain card on a plain lead as out of the suit led only', () => {
    const g = playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C'); // East throws a club on the ace of hearts
    const k = knowledgeOf(viewFor(g, 0));
    expect(k.allowed[3]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP & ~mask('AH KH QH JH 10H 9H'));
    expect(k.allowed[2]).toBe(ALL_CARDS & ~SPADES_AS_TRUMP); // North threw a heart on the second spade
  });

  it('puts the cards that are out of play in a pile of the right size when the bidder took a card (Review Focus 3)', () => {
    const g = run(
      southBids(5, 0),
      partner(0, 'card'),
      discard(0, '9D'),
      handover(2, '9S'),
      opinion(1, 'maybe'),
      decide(3, true),
    );
    const south = knowledgeOf(viewFor(g, 0));
    expect([south.hand, popcount(south.unseen), south.need, south.pile]).toEqual([
      mask('JS JC AS KS AH 9S'),
      17,
      [0, 6, 0, 6],
      5,
    ]);
    const west = knowledgeOf(viewFor(g, 1));
    expect([popcount(west.unseen), west.need, west.pile]).toEqual([18, [6, 0, 0, 6], 6]);
  });

  it('puts all six cards of a partner who sits out a big pepper in the pile', () => {
    const k = knowledgeOf(viewFor(southBids(7, 0), 1));
    expect([k.need, k.pile]).toEqual([[6, 0, 0, 6], 6]);
  });
});
