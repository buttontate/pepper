import { describe, expect, it } from 'vitest';
import { gameFromDeal, parseCards, viewFor, type Card, type Trump } from '../engine/index.ts';
import { bid, pass, partner, run, trump } from '../engine/testkit.ts';
import { bidTip, countHand, discardTip, partnerTip, trumpTip } from './learn.ts';
import { firstToSpeak, forcedDealer, southMustDeclare } from './states.ts';

const MOCKUP = [
  parseCards('JH AH 10H AC 9S 10D'),
  parseCards('10S JS QS KS AS 9H'),
  parseCards('QH KH 9D JD QD KD'),
  parseCards('AD 9C 10C JC QC KC'),
];

/** South holds `south`; the other 18 cards go to the others in order. */
function dealSouth(south: string, dealer: 0 | 1 | 2 | 3) {
  const mine = parseCards(south);
  const rest: Card[] = Array.from({ length: 24 }, (_, c) => c).filter((c) => !mine.includes(c));
  return gameFromDeal({ hands: [mine, rest.slice(0, 6), rest.slice(6, 12), rest.slice(12)], dealer });
}

const summary = (hand: string, t: Trump, leads = false) =>
  countHand(parseCards(hand), t, leads).lines.map((l) => `${l.reason} ${l.halves}`);

describe('countHand (Learn mode 5.2)', () => {
  it('counts the right bower, the ace of trump with three trumps, and a short ace', () => {
    const c = countHand(parseCards('JH AH 10H AC 9S 10D'), 1, false);
    expect(c.lines.map((l) => `${l.reason} ${l.halves}`)).toEqual([
      'right 2',
      'ace3 2',
      'trump 1',
      'aceShort 2',
      'none 0',
      'none 0',
    ]);
    expect(c.short).toBe(0);
    expect(c.alone).toBe(7);
  });

  it('treats a left bower with only two trumps as just a trump, and takes off a half for the missing trump', () => {
    const c = countHand(parseCards('JS AS AH AD 9C 10H'), 3, false);
    expect(c.lines.map((l) => `${l.reason} ${l.halves}`)).toEqual([
      'trump 1',
      'aceShort 2',
      'aceShort 2',
      'aceShort 2',
      'trump 1',
      'none 0',
    ]);
    expect(c.short).toBe(1);
    expect(c.alone).toBe(7);
  });

  it('counts nothing, and takes off a half for each trump short of three', () => {
    const c = countHand(parseCards('9S 10S 9H 10H 9D 10D'), 3, false);
    expect(c.lines.every((l) => l.reason === 'none' && l.halves === 0)).toBe(true);
    expect(c.short).toBe(3);
    expect(c.alone).toBe(-3);
  });

  it('counts the ace, king and queen of a suit at no trump when the bidder leads', () => {
    expect(summary('AS KS QS', 4, true)).toEqual(['ntAce 2', 'ntKingWithAce 2', 'ntQueen 1']);
    expect(summary('KS 9S KH', 4, true)).toEqual(['ntKing 1', 'none 0', 'none 0']);
  });

  it('tells the kings and queens that count only when the bidder leads at no trump from the cards too low (Learn mode 5.6)', () => {
    expect(summary('AS KS QS', 4, false)).toEqual(['ntAce 2', 'ntLeadOnly 0', 'ntLeadOnly 0']);
    expect(summary('KS 9S KH', 4, false)).toEqual(['ntLeadOnly 0', 'none 0', 'none 0']);
    // A queen without both its ace and king, and a king alone in its suit, count nothing whoever leads.
    expect(summary('AS QS KH QD 9D', 4, false)).toEqual(['ntAce 2', 'none 0', 'none 0', 'none 0', 'none 0']);
    // Outside no trump, the lead does not matter.
    expect(summary('AS KS QS', 1, false)).toEqual(summary('AS KS QS', 1, true));
  });

  it('counts a long ace and a king with its ace outside trump, and the run from the right bower', () => {
    expect(summary('AS KS QS 9S 10S JH', 1, false)).toEqual([
      'aceLong 1',
      'kingWithAce 1',
      'none 0',
      'none 0',
      'none 0',
      'right 2',
    ]);
    expect(summary('JH JD AH KH QH 9H', 1, false)).toEqual(['right 2', 'run 2', 'run 2', 'run 2', 'run 2', 'trump 1']);
  });
});

describe('bidTip (Learn mode 5.2)', () => {
  it('bids little pepper on deal A', () => {
    const tip = bidTip(viewFor(firstToSpeak(), 0))!;
    expect(tip).toMatchObject({ call: 6, why: 'little', total: 12 });
    expect(tip.best.trump).toBe(0);
    expect(tip.best.alone).toBe(10);
    expect(tip.all.map((c) => c.trump)).toEqual([0, 1, 2, 3, 4]);
  });

  it('bids 4 in hearts on the mockup deal', () => {
    const tip = bidTip(viewFor(gameFromDeal({ hands: MOCKUP, dealer: 3 }), 0))!;
    expect(tip).toMatchObject({ call: 4, why: 'bid', total: 9, want: 4, toBeat: null, lowest: 3 });
    expect(tip.best.trump).toBe(1);
  });

  it('passes below the lowest bid, and bids the lowest bid when forced', () => {
    const first = bidTip(viewFor(dealSouth('9S 10S 9H 10H 9D 10D', 3), 0))!;
    expect(first).toMatchObject({ call: 'pass', why: 'belowLowest', want: null });
    const forced = run(dealSouth('9S 10S 9H 10H 9D 10D', 0), pass(1), pass(2), pass(3));
    expect(bidTip(viewFor(forced, 0))).toMatchObject({ call: 3, why: 'forced', want: null });
  });

  it('passes when the count does not beat the bid to beat', () => {
    const state = run(gameFromDeal({ hands: MOCKUP, dealer: 0 }), bid(1, 4), pass(2), pass(3));
    expect(bidTip(viewFor(state, 0))).toMatchObject({
      call: 'pass',
      why: 'doesNotBeat',
      want: 4,
      toBeat: { bid: 4, by: 1 },
    });
  });

  it('is null when it is not the human turn', () => {
    expect(bidTip(viewFor(firstToSpeak(), 1))).toBeNull();
    expect(bidTip(viewFor(southMustDeclare(), 0))).toBeNull();
  });

  it('bids forced dealer deal A as the rule of thumb does', () => {
    expect(bidTip(viewFor(forcedDealer(), 0))).toMatchObject({ call: 6, why: 'little' });
  });
});

describe('trumpTip (Learn mode 5.3)', () => {
  it('names hearts for the mockup hand after it bids 4', () => {
    const state = run(gameFromDeal({ hands: MOCKUP, dealer: 3 }), bid(0, 4), pass(1), pass(2), pass(3));
    const tip = trumpTip(viewFor(state, 0))!;
    expect(tip.trump).toBe(1);
    expect(tip.best.trump).toBe(1);
    expect(tip.all).toHaveLength(5);
  });

  it('is null when it is not the human turn to name trump', () => {
    expect(trumpTip(viewFor(southMustDeclare(), 1))).toBeNull();
    expect(trumpTip(viewFor(firstToSpeak(), 0))).toBeNull();
  });
});

describe('partnerTip (Learn mode 5.4)', () => {
  const at = (level: 3 | 4 | 5 | 6 | 7) => partnerTip(viewFor(southMustDeclare(level), 0));
  it('plays together on 3 and 4, and passes a card on 5 and 6', () => {
    expect(at(3)).toMatchObject({ mode: 'together', bid: 3 });
    expect(at(4)).toMatchObject({ mode: 'together', bid: 4 });
    expect(at(5)).toMatchObject({ mode: 'card', bid: 5 });
    expect(at(6)).toMatchObject({ mode: 'card', bid: 6 });
  });
  it('is null on big pepper and when the human is not the bidder', () => {
    expect(at(7)).toBeNull();
    expect(partnerTip(viewFor(southMustDeclare(), 1))).toBeNull();
  });
});

describe('discardTip (Learn mode 5.5)', () => {
  it('discards the card of the shortest suit', () => {
    const view = viewFor(run(dealSouth('JS AS AH AD 9C 10H', 3), bid(0, 4), pass(1), pass(2), pass(3)), 0);
    const tip = discardTip(view, 3)!;
    expect(tip).toMatchObject({ card: parseCards('10H')[0], why: 'shortSuit', suitLength: 2, trump: 3 });
  });
  it('discards the lowest trump when only trumps and aces are held', () => {
    const view = viewFor(run(dealSouth('JH AH KH QH AS AC', 3), bid(0, 4), pass(1), pass(2), pass(3)), 0);
    const tip = discardTip(view, 1)!;
    expect(tip).toMatchObject({ card: parseCards('QH')[0], why: 'lowestTrump', suitLength: 4 });
  });
  it('is null when the human is not the bidder', () => {
    expect(discardTip(viewFor(southMustDeclare(), 1), 0)).toBeNull();
  });
  it('is available at the discard, after a card is chosen as the partner mode', () => {
    const state = run(southMustDeclare(), trump(0, 0), partner(0, 'card'));
    expect(discardTip(viewFor(state, 0), 0)).not.toBeNull();
  });
});
