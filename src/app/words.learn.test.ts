import { describe, expect, it } from 'vitest';
import { gameFromDeal, parseCards, viewFor, type Card } from '../engine/index.ts';
import { DEAL_A, bid, pass, run } from '../engine/testkit.ts';
import { bidTip, discardTip, partnerTip, trumpTip } from './learn.ts';
import { firstToSpeak, southMustDeclare } from './states.ts';
import { countHand, type BidTip, type CountLine } from './learn.ts';
import {
  LEARN,
  WHY,
  countSum,
  discardWhy,
  fromCountText,
  halvesText,
  learnLine,
  markText,
  partnerHead,
  reasonText,
  totalsText,
  trumpSentence,
  trumpTieText,
  whyTrumpText,
} from './words.ts';

const MOCKUP = [
  parseCards('JH AH 10H AC 9S 10D'),
  parseCards('10S JS QS KS AS 9H'),
  parseCards('QH KH 9D JD QD KD'),
  parseCards('AD 9C 10C JC QC KC'),
];

function dealSouth(south: string, dealer: 0 | 1 | 2 | 3) {
  const mine = parseCards(south);
  const rest: Card[] = Array.from({ length: 24 }, (_, c) => c).filter((c) => !mine.includes(c));
  return gameFromDeal({ hands: [mine, rest.slice(0, 6), rest.slice(6, 12), rest.slice(12)], dealer });
}

const bidLine = (state: Parameters<typeof viewFor>[0]) => learnLine(bidTip(viewFor(state, 0))!);

describe('Learn mode words (Learn mode 5.2)', () => {
  it('writes halves as tricks', () => {
    expect([7, 1, 0, 8, -1, -3].map(halvesText)).toEqual(['3½', '½', '0', '4', '−½', '−1½']);
    expect([1, 2].map((h) => markText(h as 1 | 2))).toEqual(['½', '1']);
    expect(LEARN).toEqual({ label: 'Learn', why: 'Why?', discardMark: 'Out' });
  });
});

describe('Learn mode bid line (Learn mode 5.2)', () => {
  it('words a bid', () => {
    expect(bidLine(gameFromDeal({ hands: MOCKUP, dealer: 3 }))).toBe('With ♥︎ trump: 3½ + 1 for partner = 4½. Bid 4.');
  });
  it('words the deduction for a missing trump', () => {
    expect(bidLine(dealSouth('JS AS AH AD 9C 10H', 3))).toBe(
      'With ♣︎ trump: 4 − ½ short of trumps + 1 for partner = 4½. Bid 4.',
    );
  });
  it('words little pepper', () => {
    expect(bidLine(firstToSpeak())).toBe('With ♠︎ trump: 5 + 1 for partner = 6. Little pepper.');
  });
  it('words big pepper', () => {
    expect(bidLine(dealSouth('JS JC AS KS QS 10S', 3))).toBe('With ♠︎ trump, your cards alone count 6. Big pepper.');
  });
  it('words a pass below the lowest bid, and a forced bid', () => {
    expect(bidLine(dealSouth('9S 10S 9H 10H 9D 10D', 3))).toBe(
      'With ♠︎ trump: 1 − ½ short of trumps + 1 for partner = 1½. Below 3: pass.',
    );
    const forced = run(dealSouth('9S 10S 9H 10H 9D 10D', 0), pass(1), pass(2), pass(3));
    expect(bidLine(forced)).toBe(
      'With ♠︎ trump: 1 − ½ short of trumps + 1 for partner = 1½. You must bid: 3, the lowest.',
    );
  });
  it('words a pass under a bid it does not beat', () => {
    const state = run(gameFromDeal({ hands: MOCKUP, dealer: 0 }), bid(1, 4), pass(2), pass(3));
    expect(bidLine(state)).toBe("With ♥︎ trump: 3½ + 1 for partner = 4½. 4 does not beat West's 4: pass.");
  });
});

/** South holds `south`, bid 3 as first to speak, and the others passed: the trump tip's line. */
const trumpLine = (south: string) =>
  learnLine(trumpTip(viewFor(run(dealSouth(south, 3), bid(0, 3), pass(1), pass(2), pass(3)), 0))!);

describe('Learn mode trump line (Learn mode 5.3)', () => {
  const afterBid = run(gameFromDeal({ hands: MOCKUP, dealer: 3 }), bid(0, 4), pass(1), pass(2), pass(3));
  it('words the trump', () => {
    expect(learnLine(trumpTip(viewFor(afterBid, 0))!)).toBe('♥︎ counts the most: 3½.');
  });
  it('words the trump at no trump', () => {
    const state = dealSouth('AS AH AD AC 9S 9H', 3);
    const tip = trumpTip(viewFor(run(state, bid(0, 4), pass(1), pass(2), pass(3)), 0))!;
    expect(tip.trump).toBe(4);
    expect(learnLine(tip)).toBe('No trump counts the most: 4.');
    expect(bidLine(state)).toMatch(/^At no trump: /);
  });
  it('words the deduction for a missing trump, so that the numbers add up to the marks', () => {
    // J♠ ½, 9♣ ½, A♠ 1, A♥ 1, A♦ 1: 4, less ½ for the third trump that is missing.
    expect(trumpLine('JS AS AH AD 9C 10H')).toBe('♣︎ counts the most: 4 − ½ short of trumps = 3½.');
  });
  it('names the trumps that tie, and says the ringed one comes first', () => {
    expect(trumpLine('JS 9H KH AH KC AC')).toBe('♥︎ counts the most: 3½. ♣︎ ties; ♥︎ comes first.');
    expect(trumpLine('9S 10S QS JH JD 9C')).toBe('♠︎ counts the most: 1½. ♥︎ and ♦︎ tie; ♠︎ comes first.');
    expect(trumpLine('9S AS JH AH AD 9C')).toBe(
      '♥︎ counts the most: 3½ − ½ short of trumps = 3. No trump ties; ♥︎ comes first.',
    );
  });
  it('words a deduction and a tie together', () => {
    expect(trumpLine('9S JS 9H AH KC AC')).toBe(
      '♠︎ counts the most: 4 − ½ short of trumps = 3½. ♣︎ ties; ♠︎ comes first.',
    );
    // The longest trump line there is.
    expect(trumpLine('9S AS 9H 9D KC AC')).toBe(
      '♠︎ counts the most: 2½ − ½ short of trumps = 2. ♥︎, ♦︎ and no trump tie; ♠︎ comes first.',
    );
  });
  it('leaves the tie out of the bid line', () => {
    expect(bidLine(dealSouth('JS 9H KH AH KC AC', 3))).toBe('With ♥︎ trump: 3½ + 1 for partner = 4½. Bid 4.');
  });
});

describe('Learn mode partner line (Learn mode 5.4)', () => {
  const afterBid = run(gameFromDeal({ hands: MOCKUP, dealer: 3 }), bid(0, 4), pass(1), pass(2), pass(3));
  it('words the partner call', () => {
    expect(learnLine(partnerTip(viewFor(afterBid, 0))!)).toBe(
      'On a bid of 4, bring partner along: their six cards are the +1 in your count.',
    );
    expect(learnLine(partnerTip(viewFor(southMustDeclare(5), 0))!)).toBe(
      'On a bid of 5, take a card: you need almost every trick.',
    );
    expect(learnLine(partnerTip(viewFor(southMustDeclare(6), 0))!)).toBe(
      'On little pepper, take a card: you need almost every trick.',
    );
  });
});

describe('Learn mode discard line (Learn mode 5.5)', () => {
  it('words the discard', () => {
    const short = run(dealSouth('JS AS AH AD 9C 10H', 3), bid(0, 4), pass(1), pass(2), pass(3));
    expect(learnLine(discardTip(viewFor(short, 0), 3)!)).toBe(
      "Discard 10♥︎: the lowest card that isn't a trump or an ace, from the shortest suit that has one.",
    );
    const low = run(dealSouth('JC AC KC 9C AS AH', 3), bid(0, 4), pass(1), pass(2), pass(3));
    expect(learnLine(discardTip(viewFor(low, 0), 3)!)).toBe(
      'Discard 9♣︎: every card is a trump or an ace, so the lowest trump.',
    );
  });
});

describe('Learn mode sheet words (Learn mode 5.6)', () => {
  const mockupBid = (): BidTip => bidTip(viewFor(gameFromDeal({ hands: MOCKUP, dealer: 3 }), 0))!;

  it('writes the sum of a bid in one line', () => {
    expect(countSum(mockupBid())).toBe('J♥︎ 1 · A♥︎ 1 · 10♥︎ ½ · A♣︎ 1 · partner 1 = 4½ → bid 4');
  });
  it('puts the deduction before the partner', () => {
    const tip = bidTip(viewFor(dealSouth('JS AS AH AD 9C 10H', 3), 0))!;
    expect(countSum(tip)).toBe('J♠︎ ½ · 9♣︎ ½ · A♠︎ 1 · A♥︎ 1 · A♦︎ 1 · short −½ · partner 1 = 4½ → bid 4');
  });
  it('ends the sum with the pass, and the peppers', () => {
    expect(countSum(bidTip(viewFor(dealSouth('9S 10S 9H 10H 9D 10D', 3), 0))!)).toMatch(/ → pass$/);
    expect(countSum(bidTip(viewFor(firstToSpeak(), 0))!)).toMatch(/ → little pepper$/);
    expect(countSum(bidTip(viewFor(dealSouth('JS JC AS KS QS 10S', 3), 0))!)).toMatch(/ → big pepper$/);
  });
  it('ends the sum of a trump tip with the total', () => {
    const afterBid = run(gameFromDeal({ hands: MOCKUP, dealer: 3 }), bid(0, 4), pass(1), pass(2), pass(3));
    expect(countSum(trumpTip(viewFor(afterBid, 0))!)).toBe('J♥︎ 1 · A♥︎ 1 · 10♥︎ ½ · A♣︎ 1 · partner 1 = 4½ with partner');
  });
  it('gives one sentence for each reason', () => {
    const at = (reason: CountLine['reason'], card = 0): CountLine => ({ card, reason, halves: 0 });
    const hand = parseCards('AC 9S');
    expect(
      (
        [
          'right',
          'run',
          'left3',
          'ace3',
          'trump',
          'aceLong',
          'kingWithAce',
          'ntAce',
          'ntKingWithAce',
          'ntKing',
          'ntQueen',
          'ntLeadOnly',
          'none',
        ] as const
      ).map((reason) => reasonText(at(reason), hand, 1)),
    ).toEqual([
      'Right bower, the top trump',
      'Next in a run of trumps from the right bower',
      'Left bower, with three or more trumps',
      'Ace of trump, with three or more trumps',
      'Another trump',
      'An ace, in a suit of three or more',
      'A king, with its ace',
      'An ace',
      'A king, with its ace',
      'A king, with another card of its suit',
      'A queen, with its ace and king',
      'Counts only when the bidder leads at no trump',
      'Too low to take a trick',
    ]);
  });
  it('names the suit of an ace by its length in the hand', () => {
    const only = parseCards('AC 9S 10H');
    const ace = countHand(only, 1, false).lines.find((l) => l.reason === 'aceShort')!;
    expect(reasonText(ace, only, 1)).toBe('An ace, your only club');
    const two = parseCards('AC 9C 10H');
    expect(reasonText(countHand(two, 1, false).lines[0]!, two, 1)).toBe('An ace, with one other club');
  });
  it('counts a left bower in its trump suit, not its own', () => {
    // J♠ is the left bower with clubs as trump: A♠ is then the only spade.
    const hand = parseCards('AS JC 9C');
    const ace = countHand(hand, 3, false).lines.find((l) => l.card === hand[0])!;
    expect(ace.reason).toBe('aceShort');
    expect(reasonText(ace, hand, 3)).toBe('An ace, your only spade');
  });
  it('writes the five totals with partner', () => {
    expect(totalsText(mockupBid())).toBe('♠︎ 2 · ♥︎ 4½ · ♦︎ 3½ · ♣︎ 1 · no trump 3');
    expect(whyTrumpText(1)).toBe('Every trump is counted the same way, and ♥︎ counts the most. With partner:');
  });
  it('names a tie for the most and the order that settles it, for a bid and a trump tip', () => {
    const declared = (south: string) =>
      trumpTip(viewFor(run(dealSouth(south, 3), bid(0, 3), pass(1), pass(2), pass(3)), 0))!;
    const order = 'a tie goes to the first of ♠︎, ♥︎, ♦︎, ♣︎, no trump.';
    expect(trumpTieText(bidTip(viewFor(dealSouth('JS 9H KH AH KC AC', 3), 0))!)).toBe(
      `♥︎ and ♣︎ count the same; ${order}`,
    );
    expect(trumpTieText(declared('JS 9H KH AH KC AC'))).toBe(`♥︎ and ♣︎ count the same; ${order}`);
    expect(trumpTieText(declared('9S AS JH AH AD 9C'))).toBe(`♥︎ and no trump count the same; ${order}`);
    expect(trumpTieText(declared('9S AS 9H 9D KC AC'))).toBe(`♠︎, ♥︎, ♦︎ and no trump count the same; ${order}`);
    expect(trumpTieText(mockupBid())).toBeNull();
    expect(trumpTieText(declared('JS AS AH AD 9C 10H'))).toBeNull();
  });
  it('gives one From count to bid sentence for each case', () => {
    const afterBid = (hands: string, dealer: 0 | 1 | 2 | 3 = 3) => bidTip(viewFor(dealSouth(hands, dealer), 0))!;
    expect(fromCountText(mockupBid())).toBe(
      '4½ rounds down to a bid of 4. A count of 6 with partner is little pepper, and 6 alone is big pepper.',
    );
    expect(fromCountText(bidTip(viewFor(firstToSpeak(), 0))!)).toBe(
      '6 with partner is little pepper: you ask for all six tricks. Alone, a count of 6 would be big pepper.',
    );
    expect(fromCountText(afterBid('JS JC AS KS QS 10S'))).toBe(
      'Your cards alone count 6: every trick. That is big pepper.',
    );
    expect(fromCountText(afterBid('9S 10S 9H 10H 9D 10D'))).toBe('1½ is below the lowest bid of 3, so pass.');
    const forced = bidTip(viewFor(run(dealSouth('9S 10S 9H 10H 9D 10D', 0), pass(1), pass(2), pass(3)), 0))!;
    expect(fromCountText(forced)).toBe('You are the dealer and everyone passed, so you must bid. The lowest bid is 3.');
    const beaten = bidTip(viewFor(run(gameFromDeal({ hands: MOCKUP, dealer: 0 }), bid(1, 4), pass(2), pass(3)), 0))!;
    expect(fromCountText(beaten)).toBe("4½ is a bid of 4, which does not beat West's 4. So pass.");
  });
  it('names the bid to beat when the count beats it', () => {
    // South deals, so West, North and East have called; each case has West's bid standing.
    const over = (state: Parameters<typeof viewFor>[0], level: 3 | 4 | 6) =>
      fromCountText(bidTip(viewFor(run(state, bid(1, level), pass(2), pass(3)), 0))!);
    expect(over(gameFromDeal({ hands: MOCKUP, dealer: 0 }), 3)).toBe(
      "4½ rounds down to a bid of 4, which beats West's 3. A count of 6 with partner is little pepper, and 6 alone is big pepper.",
    );
    expect(over(gameFromDeal({ hands: DEAL_A, dealer: 0 }), 4)).toBe(
      "6 with partner is little pepper, which beats West's 4: you ask for all six tricks. Alone, a count of 6 would be big pepper.",
    );
    expect(over(dealSouth('JS JC AS KS QS 10S', 0), 6)).toBe(
      "Your cards alone count 6: every trick. That is big pepper, which beats West's little pepper.",
    );
  });
  it('writes the trump sentence, the partner head and the discard lines', () => {
    const afterBid = run(gameFromDeal({ hands: MOCKUP, dealer: 3 }), bid(0, 4), pass(1), pass(2), pass(3));
    expect(trumpSentence(trumpTip(viewFor(afterBid, 0))!)).toBe(
      'Name the trump with the biggest count. Here that is ♥︎: 4½ with partner.',
    );
    expect(partnerHead(partnerTip(viewFor(afterBid, 0))!)).toBe('You bid 4 → bring partner along');
    expect(partnerHead(partnerTip(viewFor(southMustDeclare(6), 0))!)).toBe('You bid little pepper → take a card');
    expect(discardWhy(discardTip(viewFor(afterBid, 0), 1)!)).toEqual([
      'Discard 9♠︎. It passes over your trumps and your aces.',
      'Your spades are your shortest suit with a card to spare: 1 card.',
    ]);
    const low = run(dealSouth('JC AC KC 9C AS AH', 3), bid(0, 4), pass(1), pass(2), pass(3));
    expect(discardWhy(discardTip(viewFor(low, 0), 3)!)).toEqual([
      'Discard 9♣︎. Every card you hold is a trump or an ace, so the lowest trump goes.',
    ]);
    expect(WHY.countTitle).toBe('How your hand counts');
  });
});
