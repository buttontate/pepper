import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, IllegalActionError, applyAction, legalActions, newGame } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, SEED, bid, pass, run } from './testkit.ts';

const start = () => newGame({ seed: SEED, settings: DEFAULT_SETTINGS, human: 0 });

describe('a new game', () => {
  it('picks the first dealer at random and deals six cards each (5.2, 5.4 rules 1 and 2)', () => {
    const g = start();
    expect(g.hand.dealer).toBe(3);
    expect(g.hand.hands).toEqual([
      [4, 13, 14, 18, 19, 23],
      [1, 9, 15, 17, 20, 22],
      [0, 5, 10, 12, 16, 21],
      [2, 3, 6, 7, 8, 11],
    ]);
    expect(g.rng).toEqual([3256406419, 275847157, 2767730112, 1780798115]);
    expect([g.scores, g.turn, g.winner, g.history, g.hand.number]).toEqual([[0, 0], 0, null, [], 1]);
    expect(g.hand.settings).toEqual(DEFAULT_SETTINGS);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
    const dealers = [0, 0, 0, 0]; // how often each seat deals first, over 400 seeds
    for (let n = 0; n < 400; n++)
      dealers[newGame({ seed: n.toString(16).padStart(32, '0'), settings: DEFAULT_SETTINGS, human: 0 }).hand.dealer]!++;
    expect(dealers).toEqual([94, 114, 103, 89]);
  });

  it('builds a game from chosen cards and refuses a bad deal', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3, scores: [26, 28] });
    expect([g.hand.hands, g.hand.dealer, g.hand.toAct, g.scores, g.human]).toEqual([
      DEAL_A.map((h) => [...h].sort((a, b) => a - b)),
      3,
      0,
      [26, 28],
      0,
    ]);
    expect(() => gameFromDeal({ hands: [DEAL_A[0]!, DEAL_A[0]!, DEAL_A[2]!, DEAL_A[3]!], dealer: 0 })).toThrow();
  });
});

describe('bidding', () => {
  it("starts at the dealer's left and goes once around (5.2 rule 2, 5.5 rule 1)", () => {
    let g = start();
    expect([g.hand.phase, g.hand.toAct]).toEqual(['bidding', 0]);
    g = run(g, pass(0));
    expect(g.hand.toAct).toBe(1);
    g = run(g, bid(1, 3), pass(2), pass(3));
    expect([g.hand.phase, g.hand.toAct, g.hand.bidder, g.hand.bid, g.hand.forced]).toEqual(['trump', 1, 1, 3, false]);
    expect(g.hand.calls).toEqual(['pass', 3, 'pass', 'pass']);
    expect(g.turn).toBe(4);
  });

  it('allows 3, 4, 5, little pepper and big pepper by default, each higher than the last (5.5 rules 2 to 4 and 6)', () => {
    let g = start();
    expect(legalActions(g)).toEqual([pass(0), bid(0, 3), bid(0, 4), bid(0, 5), bid(0, 6), bid(0, 7)]);
    g = run(g, bid(0, 4));
    expect(legalActions(g)).toEqual([pass(1), bid(1, 5), bid(1, 6), bid(1, 7)]);
    g = run(g, pass(1), bid(2, 7));
    expect(legalActions(g)).toEqual([pass(3)]);
    g = run(g, pass(3));
    expect([g.hand.bidder, g.hand.bid]).toEqual([2, 7]);
  });

  it('allows bids from 1 when the setting says so (5.12)', () => {
    const g = newGame({ seed: SEED, settings: { lowestBid: 1, noTrumpLead: 'left' }, human: 0 });
    expect(legalActions(g)).toEqual([
      pass(0),
      bid(0, 1),
      bid(0, 2),
      bid(0, 3),
      bid(0, 4),
      bid(0, 5),
      bid(0, 6),
      bid(0, 7),
    ]);
  });

  it('makes the dealer bid after three passes, with any bid from the lowest up (5.5 rule 5)', () => {
    let g = run(start(), pass(0), pass(1), pass(2));
    expect(legalActions(g)).toEqual([bid(3, 3), bid(3, 4), bid(3, 5), bid(3, 6), bid(3, 7)]);
    expect(() => applyAction(g, pass(3))).toThrow(IllegalActionError);
    expect(() => applyAction(g, pass(3))).toThrow(expect.objectContaining({ name: 'IllegalActionError' }));
    g = run(g, bid(3, 7));
    expect([g.hand.bidder, g.hand.bid, g.hand.forced, g.hand.phase]).toEqual([3, 7, true, 'trump']);
  });

  it('refuses a call out of turn, too low, or not allowed, and leaves the state alone', () => {
    const g = run(start(), bid(0, 4));
    for (const bad of [bid(2, 5), bid(1, 4), bid(1, 3), pass(0), { type: 'continue' } as const]) {
      expect(() => applyAction(g, bad)).toThrow(IllegalActionError);
    }
    expect(g.hand.calls).toEqual([4, null, null, null]);
  });
});
