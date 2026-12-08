import {
  bidValue,
  gameWinner,
  type Action,
  type Bid,
  type Call,
  type Card,
  type Opinion,
  type Seat,
  type SeatView,
  type Trump,
} from '../engine/index.ts';
import { TABLES, cardsOf, maskOf, popcount } from './bits.ts';
import { bestTrump, count2 } from './count.ts';

const ACE = 5;
const KING = 4;
const has = (hand: number, card: number): boolean => ((hand >>> card) & 1) === 1;

/** The call version 1 makes on a hand whose count alone is `alone2` halves (spec 7.3 "Bidding"). */
export function bidForCount(alone2: number, current: Bid | null, lowestBid: 1 | 3, forced: boolean): Call {
  let want: Bid | null = null;
  if (alone2 >= 12) want = 7;
  else if (alone2 + 2 >= 12) want = 6;
  else {
    const figure = Math.floor((alone2 + 2) / 2);
    if (figure >= lowestBid) want = figure as Bid;
  }
  if (want !== null && (current === null || want > current)) return want;
  return forced ? lowestBid : 'pass';
}

/** Lowest first: a card outside trump before a trump, then by rank, then spades, hearts, diamonds, clubs. */
function lowest(cards: Card[], trump: Trump): Card {
  const t = TABLES[trump]!;
  return cards.reduce((a, b) => (t.str[b]! < t.str[a]! || (t.str[b] === t.str[a] && t.eff[b]! < t.eff[a]!) ? b : a));
}

/** Highest first, equal strengths going to the first of spades, hearts, diamonds, clubs. */
function highest(cards: Card[], trump: Trump): Card {
  const t = TABLES[trump]!;
  return cards.reduce((a, b) => (t.str[b]! > t.str[a]! || (t.str[b] === t.str[a] && t.eff[b]! < t.eff[a]!) ? b : a));
}

/** Spec 7.3 "Discard", choosing among `among` (a mask inside `hand`); suit lengths are those of `hand`. */
export function ruleDiscard(hand: number, trump: Trump, among: number = hand): Card {
  const t = TABLES[trump]!;
  let pick = -1;
  let fewest = 99;
  for (let s = 0; s < 4; s++) {
    if (s === trump) continue;
    const spare = cardsOf(among & t.suit[s]! & ~(1 << (s * 6 + ACE)));
    const length = popcount(hand & t.suit[s]!);
    if (spare.length > 0 && length < fewest) {
      fewest = length;
      pick = spare[0]!;
    }
  }
  if (pick >= 0) return pick;
  const trumps = cardsOf(among & t.trumps);
  if (trumps.length > 0) return lowest(trumps, trump);
  return cardsOf(among)[0]!;
}

/** Spec 7.3 "Hand-over rule". */
export function ruleHandover(hand: number, trump: Trump): Card {
  const t = TABLES[trump]!;
  const trumps = cardsOf(hand & t.trumps);
  return highest(trumps.length > 0 ? trumps : cardsOf(hand), trump);
}

/** Spec 7.3 "Opinion". */
export function ruleOpinion(hand: number, trump: Trump): Opinion {
  if (trump === 4) {
    let guardedKing = false;
    for (let s = 0; s < 4; s++) {
      if (has(hand, s * 6 + ACE)) return 'yes';
      if (has(hand, s * 6 + KING) && popcount(hand & (63 << (s * 6))) >= 2) guardedKing = true;
    }
    return guardedKing ? 'maybe' : 'no';
  }
  const t = TABLES[trump]!;
  const order = t.order[trump]!;
  const held = popcount(hand & t.trumps);
  if (has(hand, order[0]!) || (has(hand, order[1]!) && held >= 2) || (has(hand, order[2]!) && held >= 3)) return 'yes';
  const highTrump = order.slice(0, 5).some((c) => has(hand, c));
  const anyAce = [0, 1, 2, 3].some((s) => has(hand, s * 6 + ACE));
  return highTrump || anyAce ? 'maybe' : 'no';
}

/** Spec 7.3 "Play or let them have it", before the rule about winning the game. */
export function ruleLetsGo(own: Opinion, partners: Opinion): boolean {
  return own !== 'yes' && partners !== 'yes' && (own === 'no' || partners === 'no');
}

/** Would the bid's value, added to the bidding side's score, win the game for it? */
export function bidWinsGame(scores: [number, number], bidder: Seat, bid: Bid): boolean {
  const after: [number, number] = [scores[0], scores[1]];
  after[bidder % 2]! += bidValue(bid);
  return gameWinner(after) === bidder % 2;
}

/** The seats that played the first `count` cards of a trick, in order, starting with the leader. */
export function seatsOfTrick(leader: Seat, count: number, sittingOut: Seat | null): Seat[] {
  const out: Seat[] = [];
  for (let s = leader; out.length < count; s = ((s + 1) % 4) as Seat) if (s !== sittingOut) out.push(s);
  return out;
}

function shownOutOfTrump(view: SeatView, seat: Seat): boolean {
  const trump = view.trump as Trump;
  const t = TABLES[trump]!;
  return view.tricks.some((trick) => {
    if (trick.cards.length === 0 || t.eff[trick.cards[0]!] !== trump) return false;
    const i = seatsOfTrick(trick.leader, trick.cards.length, view.sittingOut).indexOf(seat);
    return i > 0 && t.eff[trick.cards[i]!] !== trump;
  });
}

function otherTeamMayHoldTrump(view: SeatView): boolean {
  const t = TABLES[view.trump as Trump]!;
  let accounted = maskOf(view.hand) | maskOf(view.tricks.flatMap((trick) => trick.cards));
  if (view.myDiscard !== null) accounted |= 1 << view.myDiscard;
  if ((t.trumps & ~accounted) === 0) return false;
  const l = ((view.seat + 1) % 4) as Seat;
  const r = ((view.seat + 3) % 4) as Seat;
  return !(shownOutOfTrump(view, l) && shownOutOfTrump(view, r));
}

/** Spec 7.3 "Playing a card", choosing among `options`. Suit lengths are those of the whole hand. */
function ruleCard(view: SeatView, options: Card[]): Card {
  const trump = view.trump as Trump;
  const t = TABLES[trump]!;
  const isTrump = (c: Card): boolean => ((t.trumps >>> c) & 1) === 1;
  const trick = view.tricks[view.tricks.length - 1]!;
  const trumps = options.filter(isTrump);
  const outside = options.filter((c) => !isTrump(c));
  if (trick.cards.length === 0) {
    const biddingSide = view.seat % 2 === (view.bidder as Seat) % 2;
    if (trump !== 4 && biddingSide) {
      if (trumps.length > 0 && otherTeamMayHoldTrump(view)) return highest(trumps, trump);
      return highest(outside.length > 0 ? outside : trumps, trump);
    }
    const aces = outside.filter((c) => c % 6 === ACE);
    if (aces.length > 0) return Math.min(...aces);
    if (outside.length === 0) return lowest(trumps, trump);
    const hand = maskOf(view.hand) & ~t.trumps;
    let suit = -1;
    let longest = -1;
    for (let s = 0; s < 4; s++) {
      const length = popcount(hand & t.suit[s]!);
      if (length > longest && outside.some((c) => t.eff[c] === s)) {
        longest = length;
        suit = s;
      }
    }
    return lowest(
      outside.filter((c) => t.eff[c] === suit),
      trump,
    );
  }
  const seats = seatsOfTrick(trick.leader, trick.cards.length, view.sittingOut);
  const led = t.eff[trick.cards[0]!]!;
  let best = 0;
  const beats = (c: Card, b: Card): boolean =>
    isTrump(c) ? !isTrump(b) || t.str[c]! > t.str[b]! : !isTrump(b) && t.eff[c] === led && t.str[c]! > t.str[b]!;
  trick.cards.forEach((c, i) => {
    if (i > 0 && beats(c, trick.cards[best]!)) best = i;
  });
  if (seats[best] === (view.seat + 2) % 4) return lowest(options, trump);
  const winners = options.filter((c) => beats(c, trick.cards[best]!));
  return lowest(winners.length > 0 ? winners : options, trump);
}

/** Version 1's choice among `candidates`, which must be a non-empty part of view.legal (spec 7.4 "Ties"). */
export function ruleOfThumbAmong(view: SeatView, candidates: Action[]): Action {
  const first = candidates[0];
  if (first === undefined) throw new Error('No action to choose from');
  const hand = maskOf(view.hand);
  const bidderLeads = view.settings.noTrumpLead === 'bidder';
  const pick = (want: (a: Action) => boolean): Action => candidates.find(want) ?? first;
  switch (first.type) {
    case 'pass':
    case 'bid': {
      const forced = view.seat === view.dealer && view.bid === null;
      const call = bidForCount(bestTrump(hand, bidderLeads).count2, view.bid, view.settings.lowestBid, forced);
      return pick((a) => (call === 'pass' ? a.type === 'pass' : a.type === 'bid' && a.bid === call));
    }
    case 'trump': {
      let best = first;
      let bestCount = -99;
      for (const a of candidates) {
        if (a.type !== 'trump') continue;
        const c = count2(hand, a.trump, bidderLeads);
        if (c > bestCount) {
          best = a;
          bestCount = c;
        }
      }
      return best;
    }
    case 'partner': {
      const mode = (view.bid as Bid) >= 5 ? 'card' : 'together';
      return pick((a) => a.type === 'partner' && a.mode === mode);
    }
    case 'discard': {
      const among = maskOf(candidates.map((a) => (a.type === 'discard' ? a.card : -1)).filter((c) => c >= 0));
      const card = ruleDiscard(hand, view.trump as Trump, among);
      return pick((a) => a.type === 'discard' && a.card === card);
    }
    case 'handover': {
      const card = ruleHandover(hand, view.trump as Trump);
      return pick((a) => a.type === 'handover' && a.card === card);
    }
    case 'opinion': {
      const o = ruleOpinion(hand, view.trump as Trump);
      return pick((a) => a.type === 'opinion' && a.opinion === o);
    }
    case 'decide': {
      const own = ruleOpinion(hand, view.trump as Trump);
      const letGo =
        !bidWinsGame(view.scores, view.bidder as Seat, view.bid as Bid) && ruleLetsGo(own, view.opinion as Opinion);
      return pick((a) => a.type === 'decide' && a.play === !letGo);
    }
    case 'play': {
      const cards = candidates.map((a) => (a.type === 'play' ? a.card : -1)).filter((c) => c >= 0);
      const card = ruleCard(view, cards);
      return pick((a) => a.type === 'play' && a.card === card);
    }
    case 'continue':
      return first;
  }
}

/** The rule-of-thumb player, version 1 (spec 7.3). */
export function ruleOfThumb(view: SeatView): Action {
  return ruleOfThumbAmong(view, view.legal);
}
