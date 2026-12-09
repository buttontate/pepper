// Learn mode's logic: the count of spec 7.3 card by card, and the rule-of-thumb choice at each of the bidder's four calls.
// Pure and word-free: words.ts turns a Tip into text. Counts are kept in halves, as count2 keeps them.
import type { Bid, Call, Card, Seat, SeatView, Trump } from '../engine/index.ts';
import { TABLES, maskOf, popcount } from '../bots/bits.ts';
import { bestTrump } from '../bots/count.ts';
import { bidForCount, ruleDiscard, ruleOfThumb } from '../bots/ruleOfThumb.ts';

/** Why a card counts, in the words of spec 7.3. */
export type Reason =
  | 'right' //            the right bower: 1
  | 'run' //              next in an unbroken run of trumps from the right bower: 1
  | 'left3' //            the left bower, out of the run, with three or more trumps: 1
  | 'ace3' //             the ace of trump, out of the run, with three or more trumps: 1
  | 'trump' //            any other trump: ½
  | 'aceShort' //         an ace outside trump, its suit at most two cards in the hand: 1
  | 'aceLong' //          an ace outside trump, its suit three or more: ½
  | 'kingWithAce' //      a king outside trump, with that suit's ace: ½
  | 'ntAce' //            at no trump, an ace: 1
  | 'ntKingWithAce' //    at no trump when the bidder leads, a king with its suit's ace: 1
  | 'ntKing' //           at no trump when the bidder leads, a king with another card of its suit: ½
  | 'ntQueen' //          at no trump when the bidder leads, a queen with its suit's ace and king: ½
  | 'ntLeadOnly' //       at no trump when the bidder does not lead, a king or queen that would count if they did: 0
  | 'none'; //            counts nothing
export interface CountLine {
  card: Card;
  reason: Reason;
  halves: number; // 0, 1 or 2
}
export interface Count {
  trump: Trump;
  lines: CountLine[]; //  every card of the hand, in the order given
  short: number; //       trumps short of three (0 at no trump); each takes off one half
  alone: number; //       halves: the lines' sum minus `short`; always equals count2(maskOf(hand), trump, leads)
}

const ACE = 5;
const KING = 4;
const QUEEN = 3;
const NO_TRUMP = 4;

/** The count of `hand` played alone with `trump`, line by line. Mirrors count2 in src/bots/count.ts. */
export function countHand(hand: Card[], trump: Trump, bidderLeadsNoTrump: boolean): Count {
  const mask = maskOf(hand);
  const has = (card: number): boolean => ((mask >>> card) & 1) === 1;
  const line = (card: Card, reason: Reason, halves: number): CountLine => ({ card, reason, halves });
  const suitOf = (card: Card): number => Math.floor(card / 6);

  if (trump === NO_TRUMP) {
    const lines = hand.map((card): CountLine => {
      const s = suitOf(card);
      const rank = card % 6;
      const ace = has(s * 6 + ACE);
      if (rank === ACE) return line(card, 'ntAce', 2);
      // What a king or queen counts when the bidder leads; when they do not, it counts nothing, but says why.
      let led: CountLine | null = null;
      if (rank === KING && ace) led = line(card, 'ntKingWithAce', 2);
      else if (rank === KING && popcount(mask & (63 << (s * 6))) >= 2) led = line(card, 'ntKing', 1);
      else if (rank === QUEEN && ace && has(s * 6 + KING)) led = line(card, 'ntQueen', 1);
      if (led === null) return line(card, 'none', 0);
      return bidderLeadsNoTrump ? led : line(card, 'ntLeadOnly', 0);
    });
    return { trump, lines, short: 0, alone: lines.reduce((sum, l) => sum + l.halves, 0) };
  }

  const t = TABLES[trump]!;
  const order = t.order[trump]!; // right bower, left bower, A, K, Q, 10, 9
  const held = popcount(mask & t.trumps);
  const byCard = new Map<Card, CountLine>();
  let run = true;
  order.forEach((card, i) => {
    if (!has(card)) {
      run = false;
    } else if (run) {
      byCard.set(card, i === 0 ? line(card, 'right', 2) : line(card, 'run', 2));
    } else if (held >= 3 && i === 1) {
      byCard.set(card, line(card, 'left3', 2));
    } else if (held >= 3 && i === 2) {
      byCard.set(card, line(card, 'ace3', 2));
    } else {
      byCard.set(card, line(card, 'trump', 1));
    }
  });
  const lines = hand.map((card): CountLine => {
    const known = byCard.get(card);
    if (known !== undefined) return known;
    const s = t.eff[card]!;
    const rank = card % 6;
    const ace = has(s * 6 + ACE);
    if (rank === ACE) return popcount(mask & t.suit[s]!) <= 2 ? line(card, 'aceShort', 2) : line(card, 'aceLong', 1);
    if (rank === KING && ace) return line(card, 'kingWithAce', 1);
    return line(card, 'none', 0);
  });
  const short = Math.max(0, 3 - held);
  return { trump, lines, short, alone: lines.reduce((sum, l) => sum + l.halves, 0) - short };
}

export interface BidTip {
  step: 'bid';
  call: Call; //            'pass' or a Bid: exactly ruleOfThumb(view)'s call
  best: Count; //           the best trump's count (bestTrump's choice)
  all: Count[]; //          the five counts, spades, hearts, diamonds, clubs, no trump
  total: number; //         halves with partner: best.alone + 2
  why: 'bid' | 'little' | 'big' | 'belowLowest' | 'doesNotBeat' | 'forced';
  want: Bid | null; //      what the count asks for before the bid to beat: bidForCount's `want`
  toBeat: { bid: Bid; by: Seat } | null;
  lowest: 1 | 3;
}
export interface TrumpTip {
  step: 'trump';
  trump: Trump;
  best: Count;
  all: Count[];
}
export interface PartnerTip {
  step: 'partner';
  mode: 'together' | 'card';
  bid: Bid;
}
export interface DiscardTip {
  step: 'discard';
  card: Card;
  trump: Trump;
  why: 'shortSuit' | 'lowestTrump';
  suitLength: number;
}
export type Tip = BidTip | TrumpTip | PartnerTip | DiscardTip;

const TRUMPS: Trump[] = [0, 1, 2, 3, 4];

function countAll(view: SeatView): Count[] {
  const leads = view.settings.noTrumpLead === 'bidder';
  return TRUMPS.map((t) => countHand(view.hand, t, leads));
}

const isBidder = (view: SeatView): boolean => view.bidder === view.seat;

/** Non-null only on the human's turn to call (phase 'bidding', toAct === seat). */
export function bidTip(view: SeatView): BidTip | null {
  if (view.phase !== 'bidding' || view.toAct !== view.seat) return null;
  const leads = view.settings.noTrumpLead === 'bidder';
  const all = countAll(view);
  const best = all[bestTrump(maskOf(view.hand), leads).trump]!;
  const lowest = view.settings.lowestBid;
  const forced = view.seat === view.dealer && view.bid === null;
  const total = best.alone + 2;
  let want: Bid | null = null;
  if (best.alone >= 12) want = 7;
  else if (total >= 12) want = 6;
  else if (Math.floor(total / 2) >= lowest) want = Math.floor(total / 2) as Bid;
  let why: BidTip['why'];
  if (want === null) why = forced ? 'forced' : 'belowLowest';
  else if (view.bid !== null && want <= view.bid) why = 'doesNotBeat';
  else why = want === 7 ? 'big' : want === 6 ? 'little' : 'bid';
  const toBeat = view.bid !== null && view.bidder !== null ? { bid: view.bid, by: view.bidder } : null;
  return {
    step: 'bid',
    call: bidForCount(best.alone, view.bid, lowest, forced),
    best,
    all,
    total,
    why,
    want,
    toBeat,
    lowest,
  };
}

/** Non-null only when the human is the bidder and the engine is at phase 'trump'. */
export function trumpTip(view: SeatView): TrumpTip | null {
  if (view.phase !== 'trump' || !isBidder(view) || view.toAct !== view.seat) return null;
  const choice = ruleOfThumb(view);
  if (choice.type !== 'trump') return null;
  const all = countAll(view);
  return { step: 'trump', trump: choice.trump, best: all[choice.trump]!, all };
}

/** Non-null when the human is the bidder, the engine is at 'trump' or 'partner', and the bid is not big pepper. */
export function partnerTip(view: SeatView): PartnerTip | null {
  if ((view.phase !== 'trump' && view.phase !== 'partner') || !isBidder(view) || view.bid === null) return null;
  if (view.bid === 7) return null;
  return { step: 'partner', mode: view.bid >= 5 ? 'card' : 'together', bid: view.bid };
}

/** The rule-of-thumb discard for `trump` (the drafted trump, or the engine's), from the human's hand. */
export function discardTip(view: SeatView, trump: Trump): DiscardTip | null {
  if (!['trump', 'partner', 'discard'].includes(view.phase) || !isBidder(view)) return null;
  const mask = maskOf(view.hand);
  const card = ruleDiscard(mask, trump);
  const t = TABLES[trump]!;
  const suit = t.eff[card]!;
  return {
    step: 'discard',
    card,
    trump,
    why: suit === trump ? 'lowestTrump' : 'shortSuit',
    suitLength: popcount(mask & t.suit[suit]!),
  };
}
