import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { IllegalActionError, applyAction, legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, bid, discard, handover, partner, pass, run, southBids, trump } from './testkit.ts';

const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe("the bidder's declaration", () => {
  it('lets the bidder name any suit or no trump (5.6)', () => {
    const g = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 3));
    expect(legalActions(g)).toEqual([trump(3, 0), trump(3, 1), trump(3, 2), trump(3, 3), trump(3, 4)]);
    const named = run(g, trump(3, 1)); // East names hearts and holds none
    expect([named.hand.trump, named.hand.phase, named.hand.toAct]).toEqual([1, 'partner', 3]);
  });

  it('offers bring partner along or take a card on any bid below big pepper (5.7 rules 1 and 3)', () => {
    const g = southBids(6, 0);
    expect(legalActions(g)).toEqual([partner(0, 'together'), partner(0, 'card')]);
    const together = run(g, partner(0, 'together'));
    expect([together.hand.mode, together.hand.sittingOut, together.hand.phase]).toEqual(['together', null, 'opinion']);
    expect(together.hand.hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
  });

  it('takes a card: discard first, then the partner passes one and sits out (5.7 rule 1)', () => {
    let g = run(southBids(4, 0), partner(0, 'card'));
    expect([g.hand.phase, g.hand.toAct, g.hand.sittingOut]).toEqual(['discard', 0, null]);
    expect(legalActions(g)).toEqual(sorted('JS JC AS KS AH 9D').map((card) => ({ type: 'discard', seat: 0, card })));
    g = run(g, discard(0, '9D'));
    expect([g.hand.phase, g.hand.toAct, g.hand.discard, g.hand.sittingOut]).toEqual(['handover', 2, 12, null]);
    expect(g.hand.hands[0]).toEqual(sorted('JS JC AS KS AH'));
    expect(legalActions(g)).toEqual(sorted('9S JH 10H 9H QD JD').map((card) => ({ type: 'handover', seat: 2, card })));
    g = run(g, handover(2, '9S'));
    expect(g.hand.hands[0]).toEqual(sorted('JS JC AS KS AH 9S'));
    expect(g.hand.hands[2]).toEqual([]);
    expect(g.hand.setAside).toEqual(sorted('JH 10H 9H QD JD'));
    expect([g.hand.mode, g.hand.sittingOut, g.hand.handedOver, g.hand.phase]).toEqual(['card', 2, 0, 'opinion']);
  });

  it('plays big pepper alone with no card passing (5.7 rule 2)', () => {
    const g = southBids(7, 1);
    expect([g.hand.mode, g.hand.sittingOut, g.hand.discard, g.hand.handedOver, g.hand.phase]).toEqual([
      'alone',
      2,
      null,
      null,
      'opinion',
    ]);
    expect(g.hand.hands[0]).toHaveLength(6);
    expect(g.hand.hands[2]).toEqual([]);
    expect(g.hand.setAside).toEqual(sorted('9S JH 10H 9H QD JD'));
  });

  it('refuses a card the player does not hold, and a step out of order', () => {
    const g = run(southBids(4, 0), partner(0, 'card'));
    expect(() => applyAction(g, discard(0, 'QS'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, handover(2, '9S'))).toThrow(IllegalActionError);
    expect(() => applyAction(g, discard(1, 'QS'))).toThrow(IllegalActionError);
  });
});
