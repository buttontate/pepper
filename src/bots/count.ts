import type { Trump } from '../engine/index.ts';
import { TABLES, popcount } from './bits.ts';

const ACE = 5;
const KING = 4;
const QUEEN = 3;
const has = (hand: number, card: number): boolean => ((hand >>> card) & 1) === 1;

/** Twice the hand count of spec 7.3 for the cards in `hand`, played alone with `trump`. 2 is one trick. */
export function count2(hand: number, trump: Trump, bidderLeadsNoTrump: boolean): number {
  let total = 0;
  if (trump === 4) {
    for (let s = 0; s < 4; s++) {
      const ace = has(hand, s * 6 + ACE);
      const king = has(hand, s * 6 + KING);
      if (ace) total += 2;
      if (!bidderLeadsNoTrump) continue;
      const length = popcount(hand & (63 << (s * 6)));
      if (king) total += ace ? 2 : length >= 2 ? 1 : 0;
      if (ace && king && has(hand, s * 6 + QUEEN)) total += 1;
    }
    return total;
  }
  const t = TABLES[trump]!;
  const order = t.order[trump]!; // right bower, left bower, A, K, Q, 10, 9
  const held = popcount(hand & t.trumps);
  let run = true;
  order.forEach((card, i) => {
    if (!has(hand, card)) run = false;
    else if (run) total += 2;
    else total += (i === 1 || i === 2) && held >= 3 ? 2 : 1;
  });
  for (let s = 0; s < 4; s++) {
    if (s === trump || !has(hand, s * 6 + ACE)) continue;
    total += popcount(hand & t.suit[s]!) <= 2 ? 2 : 1;
    if (has(hand, s * 6 + KING)) total += 1;
  }
  if (held < 3) total -= 3 - held;
  return total;
}

/** The trump with the best count. Equal counts go to the first of spades, hearts, diamonds, clubs, no trump. */
export function bestTrump(hand: number, bidderLeadsNoTrump: boolean): { trump: Trump; count2: number } {
  let best: Trump = 0;
  let bestCount = count2(hand, 0, bidderLeadsNoTrump);
  for (const trump of [1, 2, 3, 4] as Trump[]) {
    const c = count2(hand, trump, bidderLeadsNoTrump);
    if (c > bestCount) {
      best = trump;
      bestCount = c;
    }
  }
  return { trump: best, count2: bestCount };
}
