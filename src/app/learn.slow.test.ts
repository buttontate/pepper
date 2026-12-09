import { describe, expect, it } from 'vitest';
import {
  dealHands,
  gameFromDeal,
  rngFromNumber,
  viewFor,
  type Card,
  type GameState,
  type Seat,
  type Settings,
  type Trump,
} from '../engine/index.ts';
import { bid, partner, pass, run, trump as trumpAction } from '../engine/testkit.ts';
import { maskOf } from '../bots/bits.ts';
import { count2 } from '../bots/count.ts';
import { ruleOfThumb } from '../bots/ruleOfThumb.ts';
import { bidTip, countHand, discardTip, partnerTip, trumpTip, type BidTip } from './learn.ts';

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];

describe('countHand agrees with count2 (Learn mode 7)', () => {
  it('on every six-card hand, trump and lead setting', () => {
    const cards = Array.from({ length: 24 }, (_, c) => c);
    const hand: Card[] = [];
    let hands = 0;
    const visit = (from: number): void => {
      if (hand.length === 6) {
        hands++;
        const mask = maskOf(hand);
        for (const t of TRUMPS)
          for (const leads of [false, true]) {
            const c = countHand(hand, t, leads);
            if (c.alone !== count2(mask, t, leads) || c.lines.some((l) => ![0, 1, 2].includes(l.halves)))
              expect.fail(`${hand.join(',')} trump ${t} leads ${leads}`);
          }
        return;
      }
      for (let i = from; i < 24; i++) {
        hand.push(cards[i]!);
        visit(i + 1);
        hand.pop();
      }
    };
    visit(0);
    expect(hands).toBe(134_596);
  });
});

/** Both lowest bids under both no-trump lead rules. */
const SETTINGS: Settings[] = [
  { lowestBid: 3, noTrumpLead: 'left' },
  { lowestBid: 1, noTrumpLead: 'left' },
  { lowestBid: 3, noTrumpLead: 'bidder' },
  { lowestBid: 1, noTrumpLead: 'bidder' },
];

/** The seats before seat 0 call by the rule of thumb. Null if the bidding ends before seat 0's turn. */
function untilSouthCalls(start: GameState): GameState | null {
  let state = start;
  for (let view = viewFor(state, 0); view.phase === 'bidding'; view = viewFor(state, 0)) {
    if (view.toAct === 0) return state;
    state = run(state, ruleOfThumb(viewFor(state, view.toAct as Seat)));
  }
  return null;
}

describe('the tips agree with the rule of thumb in the human seat (Learn mode 7)', () => {
  const DEALS = 2_000;
  it('at the bid: to beat a bid or not, the forced dealer, both lowest bids and both no-trump leads', () => {
    const rng = rngFromNumber(11);
    const checks = { bid: 0, toBeat: 0, forced: 0, lowestOne: 0, bidderLeads: 0 };
    const whys = new Map<BidTip['why'], number>();
    const check = (state: GameState): void => {
      const view = viewFor(state, 0);
      const tip = bidTip(view)!;
      const action = ruleOfThumb(view);
      const call = action.type === 'bid' ? action.bid : action.type;
      if (tip.call !== call) expect.fail(`${view.hand.join(',')}: the tip calls ${tip.call}, the rule ${call}`);
      // The tip's reason agrees with its call: the count's own bid, a pass, or the forced dealer's lowest bid.
      const agrees =
        tip.why === 'bid' || tip.why === 'little' || tip.why === 'big'
          ? tip.call === tip.want
          : tip.why === 'doesNotBeat' || tip.why === 'belowLowest'
            ? tip.call === 'pass'
            : tip.call === tip.lowest;
      if (!agrees) expect.fail(`${view.hand.join(',')}: ${tip.why} with the call ${tip.call} and want ${tip.want}`);
      whys.set(tip.why, (whys.get(tip.why) ?? 0) + 1);
      checks.bid++;
      if (view.bid !== null) checks.toBeat++;
      if (view.dealer === 0 && view.bid === null) checks.forced++;
      if (view.settings.lowestBid === 1) checks.lowestOne++;
      if (view.settings.noTrumpLead === 'bidder') checks.bidderLeads++;
    };
    for (let n = 0; n < DEALS; n++) {
      const hands = dealHands(rng);
      for (const settings of SETTINGS) {
        // Every dealer, so that seat 0 calls first, second, third or last, after the rule of thumb's calls.
        for (const dealer of [0, 1, 2, 3] as const) {
          const start = gameFromDeal({ hands, dealer, settings });
          const reached = untilSouthCalls(start);
          if (reached !== null) check(reached);
          // Seat 0 deals and the others pass: the forced dealer.
          if (dealer === 0) check(run(start, pass(1), pass(2), pass(3)));
        }
      }
    }
    for (const count of Object.values(checks)) expect(count).toBeGreaterThanOrEqual(DEALS);
    for (const why of ['bid', 'little', 'big', 'belowLowest', 'doesNotBeat', 'forced'] as const)
      expect(whys.get(why), why).toBeGreaterThan(0);
  });

  it('at the bid, the trump, the partner and the discard', () => {
    const rng = rngFromNumber(7);
    const checks = { bid: 0, trump: 0, partner: 0, discard: 0 };
    for (let n = 0; n < DEALS; n++) {
      const hands = dealHands(rng);
      // Seat 0 speaks first, so seat 3 deals. The rules go round all four settings, deal by deal.
      const start = gameFromDeal({ hands, dealer: 3, settings: SETTINGS[n % SETTINGS.length] });
      const view = viewFor(start, 0);
      const call = ruleOfThumb(view);
      expect(bidTip(view)!.call).toBe(call.type === 'bid' ? call.bid : call.type);
      checks.bid++;
      // The human bids each level in turn, whatever the rule would call, so every step meets every mode.
      for (const level of [3, 4, 5, 6, 7] as const) {
        const declare = run(start, bid(0, level), pass(1), pass(2), pass(3));
        const dView = viewFor(declare, 0);
        const tTip = trumpTip(dView)!;
        const choice = ruleOfThumb(dView);
        expect(choice.type === 'trump' && choice.trump).toBe(tTip.trump);
        checks.trump++;
        const pTip = partnerTip(dView);
        const named = run(declare, trumpAction(0, tTip.trump));
        if (level === 7) {
          expect(pTip).toBeNull();
          continue;
        }
        const pView = viewFor(named, 0);
        const pChoice = ruleOfThumb(pView);
        expect(pChoice.type === 'partner' && pChoice.mode).toBe(pTip!.mode);
        expect(pTip!.mode).toBe(level >= 5 ? 'card' : 'together');
        expect(partnerTip(pView)).toEqual(pTip);
        checks.partner++;
        if (pTip!.mode === 'card') {
          const dTip = discardTip(pView, tTip.trump)!;
          const discarding = viewFor(run(named, partner(0 as Seat, 'card')), 0);
          const d = ruleOfThumb(discarding);
          expect(d.type === 'discard' && d.card).toBe(dTip.card);
          expect(discardTip(discarding, tTip.trump)).toEqual(dTip);
          checks.discard++;
        }
      }
    }
    for (const step of Object.values(checks)) expect(step).toBeGreaterThanOrEqual(DEALS);
  });
});
