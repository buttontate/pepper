import { describe, expect, it } from 'vitest';
import {
  gameFromDeal,
  parseCards,
  rngFromNumber,
  viewFor,
  type Bid,
  type GameState,
  type Opinion,
  type Seat,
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
  playCards,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';
import { ALL_CARDS, maskOf, popcount } from './bits.ts';
import { knowledgeOf, type Knowledge } from './knowledge.ts';
import { dealWeight, sampleDeal, sixesBeforeExchange } from './sampler.ts';
import { mask } from './testkit.ts';
import { TUNING } from './tuning.ts';

const A = DEAL_A.map(maskOf);
const dealA = () => gameFromDeal({ hands: DEAL_A, dealer: 3, human: null });
const deals = (k: Knowledge, count: number, seed = 1): number[][] => {
  const rng = rngFromNumber(seed);
  return Array.from({ length: count }, () => {
    const deal = [0, 0, 0, 0, 0];
    sampleDeal(k, rng, deal);
    return deal;
  });
};
/** The weight West's view gives a deal in which South holds `south`. The weights never look at where the other cards lie. */
const weightFor = (g: GameState, south: string): number => {
  const view = viewFor(g, 1);
  return dealWeight(view, knowledgeOf(view), [mask(south), A[1]!, ALL_CARDS & ~mask(south) & ~A[1]!, 0, 0], TUNING);
};

describe('dealing the unseen cards (7.4)', () => {
  it('gives every seat the right number of cards it may hold, uses every unseen card once, and repeats from the same seed', () => {
    const g = playCards(
      run(
        southBids(5, 0),
        partner(0, 'card'),
        discard(0, '9D'),
        handover(2, '9S'),
        opinion(1, 'maybe'),
        decide(3, true),
      ),
      'JS 10S 9C  AH QH 10C',
    );
    for (const seat of [0, 1, 3] as Seat[]) {
      const k = knowledgeOf(viewFor(g, seat));
      for (const deal of deals(k, 200)) {
        expect(deal[seat]).toBe(k.hand);
        expect(deal.map(popcount)).toEqual([...k.need.map((n, s) => (s === seat ? popcount(k.hand) : n)), k.pile]);
        expect(deal.reduce((a, b) => a | b, 0)).toBe(k.unseen | k.hand);
        for (const s of [0, 1, 2, 3]) if (s !== seat) expect(deal[s]! & ~k.allowed[s]!).toBe(0);
      }
      expect(deals(k, 20, 7)).toEqual(deals(k, 20, 7));
      expect(deals(k, 20, 7)).not.toEqual(deals(k, 20, 8));
    }
  });

  it('still deals when what is known leaves a single layout, however unlikely a blind shuffle is to find it (Review Focus 2)', () => {
    const [hearts, diamonds, clubs] = [mask('9H 10H JH'), mask('9D 10D JD'), mask('9C 10C JC')];
    const k: Knowledge = {
      seat: 0,
      hand: mask('AS KS QS'),
      unseen: hearts | diamonds | clubs,
      need: [0, 3, 3, 3],
      pile: 0,
      allowed: [ALL_CARDS, hearts, diamonds, clubs],
      played: [0, 0, 0, 0],
    };
    for (const deal of deals(k, 300)) expect(deal).toEqual([k.hand, hearts, diamonds, clubs, 0]);
    const loose: Knowledge = {
      ...k,
      need: [0, 3, 3, 0],
      pile: 3,
      allowed: [ALL_CARDS, hearts, diamonds | clubs, ALL_CARDS],
    };
    const piles = new Set(deals(loose, 300).map((deal) => deal[4]));
    expect(piles.size).toBeGreaterThan(5); // the cards out of play may be any three that North could also hold
    for (const pile of piles) expect([pile! & hearts, popcount(pile!)]).toEqual([0, 3]);
  });

  it('throws only when no deal fits at all', () => {
    const k: Knowledge = {
      seat: 0,
      hand: 0,
      unseen: mask('9H 10H'),
      need: [0, 1, 1, 0],
      pile: 0,
      allowed: [ALL_CARDS, mask('9D'), ALL_CARDS, ALL_CARDS],
      played: [0, 0, 0, 0],
    };
    expect(() => deals(k, 1)).toThrow();
  });
});

describe('how well a deal fits the calls (7.4 "Fitting the calls")', () => {
  const southBid4 = run(dealA(), bid(0, 4));

  it('gives 1 to a hand that would have made the same call, 0.6 one level away, 0.3 two away, and the floor beyond', () => {
    expect(weightFor(southBid4, 'JS 9S AH 10H AD 9D')).toBe(1); // version 1 bids 4
    expect(weightFor(southBid4, 'JC AC KC AS KS 9H')).toBe(TUNING.weightOneAway); // 5
    expect(weightFor(southBid4, 'JS JC AS KS AH 9D')).toBe(TUNING.weightTwoAway); // little pepper
    expect(weightFor(southBid4, 'JS JC AS KS QS 10S')).toBe(TUNING.weightFloor); // big pepper
    expect(weightFor(southBid4, '9S 10S 9H 10H 9D 10D')).toBe(TUNING.weightFloor); // would pass
  });

  it('never gives nothing: a pass with a strong hand and a bid with a weak one keep the floor (7.5 gate 7)', () => {
    const passed = run(dealA(), pass(0));
    expect(weightFor(passed, 'JS JC AS KS AH 9D')).toBe(TUNING.weightFloor);
    expect(weightFor(passed, '9S 10S 9H 10H 9D 10D')).toBe(1);
    expect(TUNING.weightFloor).toBeGreaterThan(0);
  });

  it('multiplies the factors of every seat that has called', () => {
    const view = viewFor(run(dealA(), bid(0, 4), pass(1)), 2);
    const k = knowledgeOf(view);
    expect(dealWeight(view, k, [...A, 0], TUNING)).toBe(TUNING.weightTwoAway); // South holds a little pepper; West's pass over a 4 fits its cards
    const strongWest = [A[0]!, mask('AC KC QC 10C 9C AD'), A[2]!, mask('QS 10S KH QH KD 10D'), 0]; // this West would bid 5 over the 4
    expect(dealWeight(view, k, strongWest, TUNING)).toBeCloseTo(TUNING.weightTwoAway * TUNING.weightFloor, 12);
  });

  it("gives a forced dealer's lowest bid no weight, and a higher forced bid the factor of the level it chose (7.4)", () => {
    // East, the dealer, holds a hand worth a bid of 5 and is forced to bid. West and North hold bids and passed: the floor twice.
    const hands = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) =>
      parseCards(h),
    );
    const factor = (level: Bid): number => {
      const view = viewFor(
        run(gameFromDeal({ hands, dealer: 3, human: null }), pass(0), pass(1), pass(2), bid(3, level)),
        0,
      );
      expect(view.forced).toBe(true);
      return (
        dealWeight(view, knowledgeOf(view), [...hands.map(maskOf), 0], TUNING) /
        (TUNING.weightFloor * TUNING.weightFloor)
      );
    };
    expect(factor(3)).toBeCloseTo(1, 12); // the lowest bid carries no weight
    expect(factor(5)).toBeCloseTo(1, 12); // the bid version 1 makes as forced dealer
    expect(factor(4)).toBeCloseTo(TUNING.weightOneAway, 12);
    expect(factor(7)).toBeCloseTo(TUNING.weightTwoAway, 12);
  });

  it('judges the bidder by the trump it named once it has named one', () => {
    const before = run(dealA(), bid(0, 4), pass(1), pass(2), pass(3));
    const named = run(before, trump(0, 3)); // South's clubs count 4 alone: a bid of 5, one away
    expect(weightFor(named, 'JS JC AS KS AH 9D') / weightFor(before, 'JS JC AS KS AH 9D')).toBeCloseTo(
      TUNING.weightOneAway / TUNING.weightTwoAway,
      12,
    );
  });

  it('weighs an opinion: one step from what version 1 would say 0.5, yes against no the floor', () => {
    const said = (o: Opinion, west = A[1]!) => {
      const view = viewFor(run(southBids(4, 0), partner(0, 'together'), opinion(1, o)), 3);
      return dealWeight(view, knowledgeOf(view), [A[0]!, west, A[2]!, A[3]!, 0], TUNING);
    };
    expect([said('yes') / said('maybe'), said('no') / said('maybe')]).toEqual([
      TUNING.weightOpinionNear,
      TUNING.weightOpinionNear,
    ]); // West's cards say maybe
    const bower = mask('JS 9S 9H 10H 9D 10D'); // this West would say yes
    expect(said('no', bower) / said('yes', bower)).toBeCloseTo(TUNING.weightFloor, 12);
  });

  describe('a bidder who took a card, and the partner who passed it (Review Focus 3)', () => {
    const g = run(southBids(5, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    const EAST = mask('AC KC QC 10C 9C JH'); // passes over the 5 as version 1 would

    it('puts back the six cards each held before the exchange, every way the hand-over rule allows', () => {
      // North can only have passed the jack of clubs, with the jack of spades as the discard: any other discard leaves North the jack of spades.
      expect(sixesBeforeExchange(mask('JC KS 9S AH QD JD'), mask('JS AS 10H 9H 10D 9D'), 0, null, null, true)).toEqual([
        [mask('JS KS 9S AH QD JD'), mask('JC AS 10H 9H 10D 9D')],
      ]);
      expect(sixesBeforeExchange(mask('KS 9S AH QD JD 10D'), mask('JS AS JC 10H 9H 9D'), 0, null, null, true)).toEqual(
        [],
      ); // North always keeps a higher spade
      expect(
        sixesBeforeExchange(mask('JC KS 9S AH QD JD'), mask('JS AS 10H 9H 10D 9D'), 0, null, null, false),
      ).toHaveLength(36); // a human partner may pass any card
      expect(
        sixesBeforeExchange(
          mask('JS JC AS KS AH 9S'),
          mask('JH 10H 9H QD JD 9D'),
          0,
          parseCards('9S')[0]!,
          parseCards('9D')[0]!,
          true,
        ),
      ).toEqual([[A[0]!, A[2]!]]); // the bidder knows both cards
    });

    it('judges the bidder, seen from the other team, on its six before the exchange; the floor when no way fits', () => {
      const west = viewFor(g, 1);
      const k = knowledgeOf(west);
      // South held JS KS 9S AH QD JD, worth 4: one away from its 5. North held JC AS 10H 9H 10D 9D and passed as it would.
      expect(
        dealWeight(west, k, [mask('JC KS 9S AH QD JD'), A[1]!, 0, EAST, mask('JS AS 10H 9H 10D 9D')], TUNING),
      ).toBeCloseTo(TUNING.weightOneAway, 12);
      expect(
        dealWeight(west, k, [mask('KS 9S AH QD JD 10D'), A[1]!, 0, EAST, mask('JS AS JC 10H 9H 9D')], TUNING),
      ).toBeCloseTo(TUNING.weightFloor, 12);
    });

    it("judges the partner, seen from the bidder's own seat, on the cards set aside and the card it passed", () => {
      const south = viewFor(g, 0);
      const k = knowledgeOf(south);
      expect(dealWeight(south, k, [k.hand, A[1]!, 0, A[3]!, mask('JH 10H 9H QD JD')], TUNING)).toBe(1); // North's six as dealt, worth 4
      expect(
        dealWeight(south, k, [k.hand, mask('QS 10S KH QH 10H 9H'), 0, A[3]!, mask('JH QD JD AD KD')], TUNING),
      ).toBeCloseTo(TUNING.weightFloor, 12); // this North would have bid little pepper
    });

    it('reads a big pepper partner from the pile', () => {
      const big = viewFor(southBids(7, 0), 1);
      expect(dealWeight(big, knowledgeOf(big), [A[0]!, A[1]!, 0, A[3]!, A[2]!], TUNING)).toBeCloseTo(
        TUNING.weightOneAway,
        12,
      ); // South one away; North, in the pile, and East pass as they would
    });
  });
});
