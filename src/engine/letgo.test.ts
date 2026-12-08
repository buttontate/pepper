import { describe, expect, it } from 'vitest';
import { legalActions } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, bid, decide, opinion, partner, pass, run, southBids, trump } from './testkit.ts';

/** Deal A with East dealing; `seat` becomes the bidder at level 3, names spades and brings partner along. */
function bidder(seat: 1 | 2 | 3, human: 0 | null = 0) {
  const calls = [0, 1, 2, 3].map((s) => (s === seat ? bid(seat, 3) : pass(s as 0 | 1 | 2 | 3)));
  return run(gameFromDeal({ hands: DEAL_A, dealer: 3, human }), ...calls, trump(seat, 0), partner(seat, 'together'));
}

describe('play it or let them have it', () => {
  it("has the bidder's left give the opinion and its partner decide when both are computers (5.2 rule 1, 5.8 rule 6)", () => {
    const south = run(southBids(4, 0), partner(0, 'together'));
    expect([south.hand.phase, south.hand.toAct, south.hand.opinionBy, south.hand.decisionBy]).toEqual([
      'opinion',
      1,
      1,
      3,
    ]);
    const north = bidder(2);
    expect([north.hand.opinionBy, north.hand.decisionBy]).toEqual([3, 1]);
    const eastNoHuman = bidder(3, null);
    expect([eastNoHuman.hand.opinionBy, eastNoHuman.hand.decisionBy]).toEqual([0, 2]);
  });

  it('has the computer partner give the opinion and the human decide when the human is on the other team (5.8 rule 6)', () => {
    const west = bidder(1);
    expect([west.hand.opinionBy, west.hand.decisionBy]).toEqual([2, 0]);
    const east = bidder(3);
    expect([east.hand.opinionBy, east.hand.decisionBy]).toEqual([2, 0]);
  });

  it('takes one opinion, then one decision (5.8 rules 5 and 6)', () => {
    let g = run(southBids(4, 0), partner(0, 'together'));
    expect(legalActions(g)).toEqual([opinion(1, 'yes'), opinion(1, 'maybe'), opinion(1, 'no')]);
    g = run(g, opinion(1, 'maybe'));
    expect([g.hand.phase, g.hand.toAct, g.hand.opinion]).toEqual(['decision', 3, 'maybe']);
    expect(legalActions(g)).toEqual([decide(3, true), decide(3, false)]);
    g = run(g, decide(3, true));
    expect([g.hand.phase, g.hand.letGo, g.hand.toAct]).toEqual(['play', false, 0]);
  });

  it('scores a hand that is let go and does not play it (5.8 rule 2; as examples 6 and 16)', () => {
    const five = run(southBids(5, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false));
    expect(five.hand.phase).toBe('handEnd');
    expect(five.hand.result).toMatchObject({
      bidder: 0,
      bid: 5,
      trump: 0,
      mode: 'together',
      letGo: true,
      tricks: [0, 0],
      points: [5, 0],
      scoresAfter: [5, 0],
      stoppedEarly: false,
    });
    expect([five.scores, five.history.length, five.hand.tricks, five.winner]).toEqual([[5, 0], 1, [], null]);
    const pepper = run(
      southBids(6, 0),
      partner(0, 'card'),
      { type: 'discard', seat: 0, card: 12 },
      { type: 'handover', seat: 2, card: 0 },
      opinion(1, 'no'),
      decide(3, false),
    );
    expect(pepper.hand.result?.points).toEqual([7, 0]);
  });

  it('lets the human let go a bid against them, a forced big pepper included (5.8 rule 4; as examples 11 and 14)', () => {
    const west = run(bidder(1), opinion(2, 'no'), decide(0, false));
    expect(west.hand.result?.points).toEqual([0, 3]);
    const bigPepper = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }),
      pass(0),
      pass(1),
      pass(2),
      bid(3, 7),
      trump(3, 1),
      opinion(2, 'no'),
      decide(0, false),
    );
    expect(bigPepper.hand.result).toMatchObject({ forced: true, mode: 'alone', points: [0, 14] });
  });

  it('forces play when the suit named is clubs, and only then (5.8 rules 3 and 4)', () => {
    const clubs = run(southBids(4, 3), partner(0, 'together'));
    expect([clubs.hand.phase, clubs.hand.opinionBy, clubs.hand.decisionBy, clubs.hand.letGo, clubs.hand.toAct]).toEqual(
      ['play', null, null, null, 0],
    );
    const bigClubs = southBids(7, 3);
    expect(bigClubs.hand.phase).toBe('play');
    for (const t of [0, 1, 2, 4] as const) {
      expect(run(southBids(4, t), partner(0, 'together')).hand.phase).toBe('opinion'); // spades included, though the jack of clubs is a trump
    }
    // The human's team gets no choice either (as examples 12 and 15): West names clubs, then East as forced dealer on big pepper.
    const west = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }),
      pass(0),
      bid(1, 3),
      pass(2),
      pass(3),
      trump(1, 3),
      partner(1, 'together'),
    );
    expect([west.hand.phase, west.hand.opinionBy, west.hand.decisionBy, west.hand.toAct]).toEqual([
      'play',
      null,
      null,
      1,
    ]);
    const east = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 7), trump(3, 3));
    expect([east.hand.forced, east.hand.phase, east.hand.decisionBy, east.hand.toAct]).toEqual([true, 'play', null, 3]);
  });
});
