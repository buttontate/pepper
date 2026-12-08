import { shuffle, type Bid, type Card, type RngState, type Seat, type SeatView, type Trump } from '../engine/index.ts';
import { cardsOf } from './bits.ts';
import { bestTrump, count2 } from './count.ts';
import type { Knowledge } from './knowledge.ts';
import { bidForCount, ruleHandover, ruleOpinion } from './ruleOfThumb.ts';
import type { Tuning } from './types.ts';

/** Random tries before the deal is built card by card. */
export const TRIES = 200;

/** A deal: the cards of seats 0 to 3 as masks, then the cards out of play at index 4. */
export type Deal = number[];

/** Deals the unseen cards at random, consistent with what is known. Fills `out` (length 5). */
export function sampleDeal(k: Knowledge, rng: RngState, out: Deal): void {
  const cards = cardsOf(k.unseen);
  for (let attempt = 0; attempt < TRIES; attempt++) {
    shuffle(rng, cards);
    let at = 0;
    let ok = true;
    for (let s = 0; s < 4 && ok; s++) {
      let m = s === k.seat ? k.hand : 0;
      for (let i = 0; i < k.need[s]!; i++) m |= 1 << cards[at++]!;
      if (s !== k.seat && (m & ~k.allowed[s]!) !== 0) ok = false;
      out[s] = m;
    }
    if (ok) {
      let pile = 0;
      while (at < cards.length) pile |= 1 << cards[at++]!;
      out[4] = pile;
      return;
    }
  }
  build(k, rng, cards, out);
}

/** Card by card, the most restricted cards first, going back when a card fits nowhere. */
function build(k: Knowledge, rng: RngState, cards: Card[], out: Deal): void {
  const room = [...k.need, k.pile];
  const fits = (c: Card, holder: number): boolean => holder === 4 || ((k.allowed[holder]! >>> c) & 1) === 1;
  const homes = (c: Card): number => [0, 1, 2, 3, 4].filter((h) => room[h]! > 0 && fits(c, h)).length;
  const order = cards.map((c) => ({ c, n: homes(c) })).sort((a, b) => a.n - b.n);
  for (let s = 0; s < 5; s++) out[s] = s === k.seat ? k.hand : 0;
  const place = (i: number): boolean => {
    if (i === order.length) return true;
    const c = order[i]!.c;
    const holders = [0, 1, 2, 3, 4].filter((h) => room[h]! > 0 && fits(c, h));
    shuffle(rng, holders);
    for (const h of holders) {
      room[h]!--;
      out[h]! |= 1 << c;
      if (place(i + 1)) return true;
      out[h]! &= ~(1 << c);
      room[h]!++;
    }
    return false;
  };
  if (!place(0)) throw new Error('No deal fits what this seat knows');
}

function highestBefore(view: SeatView, seat: Seat): Bid | null {
  let current: Bid | null = null;
  for (let s = (view.dealer + 1) % 4; s !== seat; s = (s + 1) % 4) {
    const call = view.calls[s];
    if (typeof call === 'number') current = call;
  }
  return current;
}

/** The factor for the call of seat `s`, judged on the six cards `six` it held when it called. */
function callFactor(view: SeatView, s: Seat, six: number, tuning: Tuning): number {
  const call = view.calls[s];
  if (call === null || call === undefined) return 1;
  const isBidder = s === view.bidder;
  const forced = isBidder && view.forced;
  if (forced && call === view.settings.lowestBid) return 1; // a forced dealer's lowest bid carries no weight (7.4)
  const bidderLeads = view.settings.noTrumpLead === 'bidder';
  const count =
    isBidder && view.trump !== null
      ? count2(six, view.trump as Trump, bidderLeads)
      : bestTrump(six, bidderLeads).count2;
  const would = bidForCount(count, highestBefore(view, s), view.settings.lowestBid, forced);
  if (would === 'pass' || call === 'pass') return would === call ? 1 : tuning.weightFloor;
  const away = Math.abs(would - call);
  return away === 0 ? 1 : away === 1 ? tuning.weightOneAway : away === 2 ? tuning.weightTwoAway : tuning.weightFloor;
}

/**
 * Every way the six cards of a bidder who took a card, and of its partner, may have been before the exchange: pairs
 * of [the bidder's six, the partner's six]. `current` is the bidder's six now, played cards included; `outOfPlay` is
 * the discard and the partner's other five. Each pair puts back one card of `current` as the card handed over and one
 * of `outOfPlay` as the discard; a card the seat knows (`handedOver`, `discard`) is the only one tried. With
 * `ruleApplies`, only the pairs in which the hand-over rule, applied to the partner's six, picks that card are kept.
 */
export function sixesBeforeExchange(
  current: number,
  outOfPlay: number,
  trump: Trump,
  handedOver: Card | null,
  discard: Card | null,
  ruleApplies: boolean,
): [number, number][] {
  const pairs: [number, number][] = [];
  for (const h of handedOver === null ? cardsOf(current) : [handedOver]) {
    for (const d of discard === null ? cardsOf(outOfPlay) : [discard]) {
      const partners = (outOfPlay & ~(1 << d)) | (1 << h);
      if (ruleApplies && ruleHandover(partners, trump) !== h) continue;
      pairs.push([(current & ~(1 << h)) | (1 << d), partners]);
    }
  }
  return pairs;
}

/**
 * How well a deal fits what the other seats called and said (spec 7.4 "Fitting the calls"): a product of one
 * factor for each call and each opinion, never below the floor.
 */
export function dealWeight(view: SeatView, k: Knowledge, deal: readonly number[], tuning: Tuning): number {
  const bidder = view.bidder;
  const partner = bidder === null ? null : (((bidder + 2) % 4) as Seat);
  const exchanged = view.mode === 'card' && partner !== null && view.cardCounts[partner] === 0;
  let weight = 1;
  for (let s = 0; s < 4; s++) {
    if (s === view.seat || (exchanged && (s === bidder || s === partner))) continue;
    const six = view.mode === 'alone' && s === partner ? deal[4]! : deal[s]! | k.played[s]!;
    weight *= callFactor(view, s as Seat, six, tuning);
    if (view.opinionBy === s && view.opinion !== null) {
      const would = ruleOpinion(six, view.trump as Trump);
      if (would !== view.opinion)
        weight *= would === 'maybe' || view.opinion === 'maybe' ? tuning.weightOpinionNear : tuning.weightFloor;
    }
  }
  if (exchanged) {
    // The bidder and its partner are judged on their six cards before the exchange, averaged over the ways it may have gone.
    const b = bidder as Seat;
    const p = partner as Seat;
    const outOfPlay = deal[4]! | (view.myDiscard === null ? 0 : 1 << view.myDiscard);
    const trump = view.trump as Trump;
    const pairs = sixesBeforeExchange(
      deal[b]! | k.played[b]!,
      outOfPlay,
      trump,
      view.handedOver,
      view.myDiscard,
      view.human !== p,
    );
    let sum = 0;
    for (const [own, partners] of pairs)
      sum +=
        (b === view.seat ? 1 : callFactor(view, b, own, tuning)) *
        (p === view.seat ? 1 : callFactor(view, p, partners, tuning));
    weight *= pairs.length === 0 ? tuning.weightFloor : sum / pairs.length;
  }
  return weight;
}
