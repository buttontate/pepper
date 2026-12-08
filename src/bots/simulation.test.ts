// src/bots/simulation.test.ts
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  decisionSeed,
  gameFromDeal,
  legalActions,
  parseCards,
  viewFor,
  type GameState,
  type Seat,
  type SeatView,
  type Trump,
} from '../engine/index.ts';
import {
  CONTINUE,
  DEAL_A,
  bid,
  decide as decideAction,
  discard,
  handover,
  opinion,
  partner,
  pass,
  play,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';
import { decide, ruleOfThumb } from './index.ts';
import { firstLeader, nearBest } from './simulation.ts';
import { CAP_MS, TUNING } from './tuning.ts';

const dealA = (scores: [number, number] = [0, 0]) => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null, scores });
const viewOf = (g: GameState): SeatView => viewFor(g, g.hand.toAct as Seat);
const ask = (g: GameState) => decide(viewOf(g), decisionSeed(g, g.hand.toAct as Seat));
const broken = (): number => {
  throw new Error('the clock was read');
};
/** Six sure tricks in spades for South; East deals. */
const SURE = ['JS JC AS KS QS 10S', '9S AH KH QH JH 10H', '9H AD KD QD JD 10D', '9D AC KC QC 10C 9C'].map((h) =>
  parseCards(h),
);
/** South holds nothing worth a bid. */
const WEAK = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) =>
  parseCards(h),
);
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decideAction(3, true));
/** South bids 5 in spades and takes a card: North sits out. South is to lead. */
const three = () =>
  run(
    southBids(5, 0),
    partner(0, 'card'),
    discard(0, '9D'),
    handover(2, '9S'),
    opinion(1, 'maybe'),
    decideAction(3, true),
  );

/** Plays a hand to its end with `decide` in every seat, checking each answer on the way. Returns how many decisions were made. */
function playHand(g: GameState): number {
  let decisions = 0;
  while (g.hand.phase !== 'handEnd') {
    if (g.hand.toAct === null) {
      g = applyAction(g, CONTINUE);
      continue;
    }
    const d = ask(g);
    expect(legalActions(g)).toContainEqual(d.action);
    expect(d.note).toBeNull();
    expect(d.estimate === null).toBe(d.action.type !== 'bid');
    expect(d.chance === null).toBe(!(d.action.type === 'partner' || (d.action.type === 'trump' && g.hand.bid === 7)));
    decisions++;
    g = applyAction(g, d.action);
  }
  return decisions;
}

describe('decide: always an answer (7.4)', () => {
  it('throws only when the seat has nothing to decide', () => {
    expect(() => decide(viewFor(dealA(), 1), 1)).toThrow();
  });

  it('returns the only legal action at once, and always hands over by the rule of 7.3, without dealing and without reading the clock', () => {
    expect(decide(viewOf(run(dealA(), bid(0, 7))), 1, { now: broken })).toEqual({
      action: pass(1),
      estimate: null,
      chance: null,
      note: null,
    });
    const g = run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'));
    expect(decide(viewOf(g), 1, { now: broken })).toEqual({
      action: handover(2, '9S'),
      estimate: null,
      chance: null,
      note: null,
    });
  });

  it('answers with the rule-of-thumb choice, marked, when the 3-second cap passes before one dealt hand is finished (Review Focus 5)', () => {
    for (const g of [dealA(), run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), southBids(4, 0), table(), three()]) {
      let calls = 0;
      const d = decide(viewOf(g), 1, { now: () => (calls++ === 0 ? 0 : CAP_MS + 1) });
      expect(d).toEqual({ action: ruleOfThumb(viewOf(g)), estimate: null, chance: null, note: 'capped' });
    }
  });

  it('answers with the best so far, marked, when the cap passes after some dealt hands (Review Focus 5)', () => {
    for (const g of [dealA(), southBids(4, 0), table(), three()]) {
      let calls = 0;
      const d = decide(viewOf(g), 1, { now: () => (calls++ < 6 ? 0 : CAP_MS + 1) });
      expect(d.note).toBe('capped');
      expect(viewOf(g).legal).toContainEqual(d.action);
    }
    let calls = 0;
    expect(decide(viewOf(table()), 1, { now: () => (calls++, 0) }).note).toBeNull();
    expect(calls).toBe(1 + TUNING.dealsPlay); // read once at the start and once before each dealt hand
  });

  it('answers with the rule-of-thumb choice, marked, when the simulation fails (Review Focus 5)', () => {
    for (const g of [dealA(), table()])
      expect(decide(viewOf(g), 1, { now: broken })).toEqual({
        action: ruleOfThumb(viewOf(g)),
        estimate: null,
        chance: null,
        note: 'error',
      });
  });
});

describe('decide: repeatable (7.4)', () => {
  const positions = () => [
    dealA(),
    run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)),
    southBids(4, 0),
    run(southBids(5, 0), partner(0, 'card')),
    run(southBids(4, 0), partner(0, 'together')),
    run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe')),
    table(),
    run(table(), play(0, 'JC')),
    three(),
  ];

  it('gives the same answer to the same view and seed, also after a save and reload, whatever it was asked in between (Review Focus 1)', () => {
    const first = positions().map((g) => ask(g));
    const again = positions()
      .reverse()
      .map((g) => decide(JSON.parse(JSON.stringify(viewOf(g))) as SeatView, decisionSeed(g, g.hand.toAct as Seat)));
    expect(again.reverse()).toEqual(first);
    for (const d of first) expect(d.note).toBeNull();
  });

  it('gives an estimate with a bid, the chance of the contract chosen with partner or alone, and nothing with anything else', () => {
    const [bidding, naming, choosing] = positions().map((g) => ask(g));
    expect(bidding!.action.type).toBe('bid');
    expect(bidding!.estimate).toBeGreaterThanOrEqual(TUNING.bidThresholds[(bidding!.action as { bid: number }).bid]!);
    expect(bidding!.estimate).toBeLessThanOrEqual(1);
    expect([bidding!.chance, naming!.estimate, naming!.chance, choosing!.action.type, choosing!.estimate]).toEqual([
      null,
      null,
      null,
      'partner',
      null,
    ]);
    expect(choosing!.chance).toBeGreaterThan(0);
    expect(choosing!.chance).toBeLessThanOrEqual(1);
    expect(ask(gameFromDeal({ hands: WEAK, dealer: 3, human: null }))).toEqual({
      action: pass(0),
      estimate: null,
      chance: null,
      note: null,
    });
  });
});

describe('decide: each kind of decision (7.4)', () => {
  it('bids big pepper on six sure tricks and names the suit (7.5 gate 9)', () => {
    const g = gameFromDeal({ hands: SURE, dealer: 3, human: null });
    const first = ask(g);
    expect(first.action).toEqual(bid(0, 7));
    expect(first.estimate).toBeCloseTo(1, 9);
    const naming = ask(run(g, bid(0, 7), pass(1), pass(2), pass(3)));
    expect(naming.action).toEqual(trump(0, 0));
    expect(naming.chance).toBeCloseTo(1, 9); // on big pepper the trump is the bidder's last choice
  });

  it('as forced dealer bids the lowest allowed bid when no level reaches its threshold, and says how likely that bid is', () => {
    const d = ask(run(gameFromDeal({ hands: WEAK, dealer: 0, human: null }), pass(1), pass(2), pass(3)));
    expect(d.action).toEqual(bid(0, 3));
    expect(d.estimate).toBeGreaterThanOrEqual(0);
    expect(d.estimate).toBeLessThan(TUNING.bidThresholds[3]!);
    const low = run(
      gameFromDeal({ hands: WEAK, dealer: 0, human: null, settings: { lowestBid: 1, noTrumpLead: 'left' } }),
      pass(1),
      pass(2),
      pass(3),
    );
    expect(ask(low).action).toEqual(bid(0, 1));
  });

  it('never lets a bid go when its value would win the game for the bidding side (7.4)', () => {
    const g = run(southBids(4, 0, { scores: [26, 10] }), partner(0, 'together'), opinion(1, 'no'));
    expect(ask(g).action).toEqual(decideAction(3, true));
    const pepper = run(
      dealA([23, 10]),
      bid(0, 6),
      pass(1),
      pass(2),
      pass(3),
      trump(0, 0),
      partner(0, 'together'),
      opinion(1, 'no'),
    );
    expect(ask(pepper).action).toEqual(decideAction(3, true));
  });

  it(
    'plays whole hands legally with four players and with three, a partner sitting out (Review Focus 3)',
    { timeout: 60_000 },
    () => {
      expect(playHand(dealA())).toBeGreaterThan(20);
      expect(playHand(three())).toBe(18);
      expect(playHand(run(dealA(), bid(0, 7), pass(1), pass(2), pass(3)))).toBeGreaterThan(3);
    },
  );

  it('plays on when the scores are far below zero or both near 30', { timeout: 60_000 }, () => {
    for (const scores of [
      [-40, -38],
      [29, 29],
      [28, -12],
      [-9, 29],
    ] as [number, number][])
      playHand(dealA(scores));
  });
});

describe('the first lead (5.9 rule 2, 7.4 "Its own copy of the rules")', () => {
  it('names the same first leader as the engine for every bidder, trump, lead setting and way of playing', () => {
    let checked = 0;
    for (const noTrumpLead of ['left', 'bidder'] as const)
      for (const bidder of [0, 1, 2, 3] as Seat[])
        for (const t of [0, 1, 2, 3, 4] as Trump[])
          for (const way of ['together', 'card', 'alone'] as const) {
            let g = gameFromDeal({
              hands: DEAL_A,
              dealer: ((bidder + 3) % 4) as Seat,
              human: null,
              settings: { lowestBid: 3, noTrumpLead },
            });
            while (g.hand.phase !== 'play') {
              const seat = g.hand.toAct as Seat;
              const legal = legalActions(g);
              const want = legal.find(
                (a) =>
                  (a.type === 'bid' && a.bid === (way === 'alone' ? 7 : 5)) ||
                  (a.type === 'trump' && a.trump === t) ||
                  (a.type === 'partner' && a.mode === way) ||
                  (a.type === 'decide' && a.play),
              );
              g = applyAction(g, g.hand.phase === 'bidding' && seat !== bidder ? pass(seat) : (want ?? legal[0]!));
            }
            expect([noTrumpLead, bidder, t, way, g.hand.mode, firstLeader(bidder, t, noTrumpLead)]).toEqual([
              noTrumpLead,
              bidder,
              t,
              way,
              way,
              g.hand.toAct,
            ]);
            checked++;
          }
    expect(checked).toBe(120);
  });
});

describe('near ties go to version 1 (7.4 "Ties")', () => {
  const naming = () => viewFor(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), 0);
  const trumps = [trump(0, 0), trump(0, 1), trump(0, 2), trump(0, 3), trump(0, 4)];
  const NONE = [0, 0, 0, 0, 0]; // no option changes the game

  it('takes the best option when no other is within the margin', () => {
    expect(nearBest(naming(), 0.05, trumps, NONE, [19.8, 20, 0, 19.8, 19.89], 2)).toEqual(trump(0, 1));
  });

  it('gives the options whose averages are within the margin of the best to the rule of thumb, and no others', () => {
    // Two dealt hands of weight 1: averages 10 for hearts, 9.955 for no trump, 9.9 for clubs. South's count is 8 in clubs, 4 at no trump, 1 in hearts.
    expect(nearBest(naming(), 0.05, trumps, NONE, [0, 20, 0, 19.8, 19.91], 2)).toEqual(trump(0, 4));
    expect(nearBest(naming(), 0.05, trumps, NONE, [0, 20, 0, 19.91, 19.91], 2)).toEqual(trump(0, 3));
    expect(nearBest(naming(), 0.05, trumps, NONE, [20, 20, 20, 20, 20], 2)).toEqual(trump(0, 0));
  });

  it('puts the game first: only the options that win or save it as often as the best go on to the points (7.4 "What is maximised")', () => {
    expect(nearBest(naming(), 0.05, trumps, [0, 0.05, 0, 0, 0], [20, -20, 0, 0, 0], 2)).toEqual(trump(0, 1)); // hearts wins the game on 2.5% more of the weight
    expect(nearBest(naming(), 0.05, trumps, [0.3, 0.1 + 0.2, 0, 0, 0], [20, 0, 0, 0, 0], 2)).toEqual(trump(0, 0)); // equal but for rounding: the points decide
  });
});
