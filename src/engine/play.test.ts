import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { IllegalActionError, applyAction, legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import {
  CONTINUE,
  DEAL_A,
  LINE_4_2,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  southBids,
  trump,
} from './testkit.ts';

const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);
const cardsOf = (g: ReturnType<typeof southBids>) => legalActions(g).map((a) => (a.type === 'play' ? a.card : -1));
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));

describe('the first lead', () => {
  it('belongs to the bidder at a trump suit (5.9 rule 2)', () => {
    expect(table().hand.toAct).toBe(0);
    expect(table().hand.tricks).toEqual([{ leader: 0, cards: [], winner: null }]);
  });
  it("belongs to the bidder's left at no trump by default, alone or not (5.9 rule 2)", () => {
    const together = run(southBids(4, 4), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(together.hand.toAct).toBe(1);
    const bigPepper = run(southBids(7, 4), opinion(1, 'maybe'), decide(3, true));
    expect(bigPepper.hand.toAct).toBe(1);
    const card = run(
      southBids(6, 4),
      partner(0, 'card'),
      discard(0, '9D'),
      handover(2, '9S'),
      opinion(1, 'maybe'),
      decide(3, true),
    );
    expect(card.hand.toAct).toBe(1); // a little pepper, alone with a card
    const west = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }),
      pass(0),
      bid(1, 3),
      pass(2),
      pass(3),
      trump(1, 4),
      partner(1, 'together'),
      opinion(2, 'maybe'),
      decide(0, true),
    );
    expect(west.hand.toAct).toBe(2);
  });
  it('belongs to the bidder at no trump under the other setting (5.12)', () => {
    const g = run(
      southBids(4, 4, { settings: { lowestBid: 3, noTrumpLead: 'bidder' } }),
      partner(0, 'together'),
      opinion(1, 'maybe'),
      decide(3, true),
    );
    expect(g.hand.toAct).toBe(0);
  });
});

describe('a trick', () => {
  it('goes clockwise, each player following suit, the left bower counting as trump (5.9 rules 3 to 5)', () => {
    let g = table();
    expect(cardsOf(g)).toEqual(sorted('JS JC AS KS AH 9D'));
    g = run(g, play(0, 'JC'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([1, sorted('QS 10S')]);
    g = run(g, play(1, '10S'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([2, sorted('9S')]);
    g = run(g, play(2, '9S'));
    expect([g.hand.toAct, cardsOf(g)]).toEqual([3, sorted('AC KC QC 10C 9C 10D')]);
    expect(() => applyAction(g, play(3, 'JC'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, play(0, 'AS'))).toThrow(IllegalActionError);
  });

  it('makes players follow suit at no trump, where the jack of clubs is a club (5.9 rule 5, 5.3 rule 4)', () => {
    // West leads at no trump. Spades are led, North follows, East has none, and South must play a spade.
    const g = playCards(
      run(southBids(4, 4), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)),
      'QS 9S 10D',
    );
    expect([g.hand.toAct, cardsOf(g)]).toEqual([0, sorted('JS AS KS')]);
  });

  it('waits after its last card, then the winner leads the next (5.9 rules 6 and 7, 8.2)', () => {
    let g = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect([g.hand.phase, g.hand.toAct, g.hand.tricksWon]).toEqual(['trickEnd', null, [1, 0]]);
    expect(g.hand.tricks).toEqual([{ leader: 0, cards: parseCards('JC 10S 9S 9C'), winner: 0 }]);
    expect(legalActions(g)).toEqual([CONTINUE]);
    expect(() => applyAction(g, play(0, 'AS'))).toThrow(IllegalActionError);
    g = run(g, CONTINUE);
    expect([g.hand.phase, g.hand.toAct, g.hand.tricks.length, g.hand.tricks[1]]).toEqual([
      'play',
      0,
      2,
      { leader: 0, cards: [], winner: null },
    ]);
    g = run(g, play(0, '9D'), play(1, 'AD'), play(2, 'JD'), play(3, '10D'), CONTINUE);
    expect([g.hand.toAct, g.hand.tricksWon]).toEqual([1, [1, 1]]);
  });

  it('is won by a trump over the suit led (5.9 rule 6)', () => {
    const g = playCards(table(), 'JC 10S 9S 9C  9D AD JD 10D  KD QD QC AH  KH 9H 10C JS');
    expect([g.hand.tricks[3]?.winner, g.hand.tricksWon, g.hand.phase]).toEqual([0, [2, 2], 'trickEnd']);
  });

  it('skips a partner who is sitting out (5.9 rule 4)', () => {
    let g = run(
      southBids(4, 0),
      partner(0, 'card'),
      discard(0, '9D'),
      handover(2, '9S'),
      opinion(1, 'maybe'),
      decide(3, true),
    );
    g = run(g, play(0, 'JC'), play(1, '10S'));
    expect(g.hand.toAct).toBe(3);
    g = run(g, play(3, '9C'));
    expect([g.hand.phase, g.hand.tricks[0]]).toEqual([
      'trickEnd',
      { leader: 0, cards: parseCards('JC 10S 9C'), winner: 0 },
    ]);
  });

  it('plays all six tricks on a bid of 1 to 5 (5.9 rules 1 and 9)', () => {
    const g = playCards(table(), LINE_4_2);
    expect([g.hand.phase, g.hand.tricks.length, g.hand.tricksWon]).toEqual(['trickEnd', 6, [4, 2]]);
    expect(g.hand.hands).toEqual([[], [], [], []]);
  });
});
