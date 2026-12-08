import { describe, expect, it } from 'vitest';
import {
  cardCode,
  gameFromDeal,
  parseCards,
  viewFor,
  type Bid,
  type GameState,
  type Seat,
  type Trump,
} from '../engine/index.ts';
import {
  DEAL_A,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';
import {
  bidForCount,
  bidWinsGame,
  ruleDiscard,
  ruleHandover,
  ruleLetsGo,
  ruleOfThumb,
  ruleOfThumbAmong,
  ruleOpinion,
} from './ruleOfThumb.ts';
import { VECTORS, mask } from './testkit.ts';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];
const codes = (cards: number[]) => cards.map(cardCode).join(' ');
/** What version 1 does for whoever is to act. */
const choice = (g: GameState) => ruleOfThumb(viewFor(g, g.hand.toAct as Seat));
const dealA = () => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null });
/** A deal in which South holds nothing worth a bid. */
const WEAK = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) =>
  parseCards(h),
);

describe('version 1 bidding (7.3 "Bidding")', () => {
  it.each(VECTORS)('calls on %s', (_hand, left, bidder, calls, _trump, callB) => {
    const alone = Math.max(...left);
    expect([
      bidForCount(alone, null, 3, false),
      bidForCount(alone, null, 3, true),
      bidForCount(alone, null, 1, false),
      bidForCount(alone, 4, 3, false),
    ]).toEqual(calls);
    expect(bidForCount(Math.max(...bidder), null, 3, false)).toBe(callB);
  });

  it('bids big pepper on a count alone of 6, little pepper on a count with partner of 6 or more, else that count rounded down', () => {
    expect([12, 11, 10, 9, 8, 7, 6, 5, 4].map((alone2) => bidForCount(alone2, null, 3, false))).toEqual([
      7, 6, 6, 5, 5, 4, 4, 3, 3,
    ]);
    expect([3, 2, 1, 0, -3].map((alone2) => bidForCount(alone2, null, 3, false))).toEqual([
      'pass',
      'pass',
      'pass',
      'pass',
      'pass',
    ]);
    expect([3, 2, 1, 0, -1, -3].map((alone2) => bidForCount(alone2, null, 1, false))).toEqual([
      2,
      2,
      1,
      1,
      'pass',
      'pass',
    ]);
  });

  it('makes its bid only if it beats the current bid, and as forced dealer falls back to the lowest allowed bid', () => {
    expect([bidForCount(8, 4, 3, false), bidForCount(8, 5, 3, false), bidForCount(12, 6, 3, false)]).toEqual([
      5,
      'pass',
      7,
    ]);
    expect([bidForCount(0, null, 3, true), bidForCount(0, null, 1, true), bidForCount(-3, null, 1, true)]).toEqual([
      3, 1, 1,
    ]);
  });

  it('bids through the engine: first to speak, over a bid, and as forced dealer', () => {
    expect(choice(dealA())).toEqual(bid(0, 6));
    expect(choice(run(dealA(), bid(0, 4)))).toEqual(pass(1));
    expect(choice(run(dealA(), pass(0), pass(1), pass(2)))).toEqual(bid(3, 4));
    const weak = run(gameFromDeal({ hands: WEAK, dealer: 0, human: null }), pass(1), pass(2), pass(3));
    expect(choice(weak)).toEqual(bid(0, 3));
    const low = run(
      gameFromDeal({ hands: WEAK, dealer: 0, human: null, settings: { lowestBid: 1, noTrumpLead: 'left' } }),
      pass(1),
      pass(2),
      pass(3),
    );
    expect(choice(low)).toEqual(bid(0, 1));
  });
});

describe('version 1 after the bid (7.3)', () => {
  it.each(VECTORS)(
    'discards, hands over and gives its opinion with %s',
    (hand, _l, _b, _c, _t, _cb, _tb, discards, handovers, opinions) => {
      expect(codes(TRUMPS.map((t) => ruleDiscard(mask(hand), t)))).toBe(discards);
      expect(codes(TRUMPS.map((t) => ruleHandover(mask(hand), t)))).toBe(handovers);
      expect(TRUMPS.map((t) => ruleOpinion(mask(hand), t)).join(' ')).toBe(opinions);
    },
  );

  it('names the trump with the best count ("Trump")', () => {
    expect(choice(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)))).toEqual(trump(0, 0));
    expect(choice(run(dealA(), pass(0), pass(1), pass(2), bid(3, 3)))).toEqual(trump(3, 3));
  });

  it('takes a card on a bid of 5 or little pepper and brings partner along on 1 to 4 ("Partner or alone")', () => {
    expect(([3, 4, 5, 6] as Bid[]).map((level) => choice(southBids(level, 0)))).toEqual([
      partner(0, 'together'),
      partner(0, 'together'),
      partner(0, 'card'),
      partner(0, 'card'),
    ]);
  });

  it('discards and hands over through the engine ("Discard", "Hand-over rule")', () => {
    const g = run(southBids(5, 0), partner(0, 'card'));
    expect(choice(g)).toEqual(discard(0, '9D'));
    expect(choice(run(g, discard(0, '9D')))).toEqual(handover(2, '9S'));
  });

  it('says what its cards say ("Opinion")', () => {
    expect(choice(run(southBids(4, 0), partner(0, 'together')))).toEqual(opinion(1, 'maybe'));
    expect(choice(run(southBids(4, 4), partner(0, 'together')))).toEqual(opinion(1, 'yes'));
  });

  it('lets a bid go when neither opinion is yes and at least one is no ("Play or let them have it")', () => {
    expect([ruleLetsGo('maybe', 'no'), ruleLetsGo('no', 'maybe'), ruleLetsGo('no', 'no')]).toEqual([true, true, true]);
    expect([ruleLetsGo('maybe', 'maybe'), ruleLetsGo('yes', 'no'), ruleLetsGo('no', 'yes')]).toEqual([
      false,
      false,
      false,
    ]);
    const table = run(southBids(4, 0), partner(0, 'together'));
    expect(choice(run(table, opinion(1, 'no')))).toEqual(decide(3, false)); // East itself would say maybe
    expect(choice(run(table, opinion(1, 'maybe')))).toEqual(decide(3, true));
    expect(choice(run(southBids(4, 4), partner(0, 'together'), opinion(1, 'no')))).toEqual(decide(3, true)); // East holds an ace: yes
  });

  it('never lets a bid go when its value would win the game for the bidding side', () => {
    expect([
      bidWinsGame([26, 10], 0, 4),
      bidWinsGame([25, 10], 0, 4),
      bidWinsGame([10, 26], 0, 4),
      bidWinsGame([10, 23], 1, 6),
    ]).toEqual([true, false, false, true]);
    expect(bidWinsGame([26, 30], 0, 4)).toBe(false); // 30 all is a tie, and a tie plays on
    const table = run(southBids(4, 0, { scores: [26, 10] }), partner(0, 'together'), opinion(1, 'no'));
    expect(choice(table)).toEqual(decide(3, true));
  });
});

describe('version 1 among some of the legal actions (7.4 "Ties")', () => {
  it('applies its rule to those options only', () => {
    const naming = viewFor(run(dealA(), bid(0, 4), pass(1), pass(2), pass(3)), 0);
    expect(ruleOfThumbAmong(naming, [trump(0, 1), trump(0, 3), trump(0, 4)])).toEqual(trump(0, 3)); // clubs counts 8, no trump 4, hearts 1
    const discarding = viewFor(run(southBids(5, 0), partner(0, 'card')), 0);
    expect(ruleOfThumbAmong(discarding, [discard(0, 'AH'), discard(0, 'KS')])).toEqual(discard(0, 'KS')); // neither is spare: the lowest trump offered
    expect(() => ruleOfThumbAmong(naming, [])).toThrow();
  });
});
