import { effectiveSuit, isTrump, strength, type Card, type Suit, type Trump } from './cards.ts';

/** The cards of the hand that may be played, ascending. `led` is the effective suit of the card led, or null when leading. */
export function legalCards(hand: Card[], led: Suit | null, trump: Trump): Card[] {
  const sorted = [...hand].sort((a, b) => a - b);
  if (led === null) return sorted;
  const following = sorted.filter((c) => effectiveSuit(c, trump) === led);
  return following.length > 0 ? following : sorted;
}

/** The index in `cards`, where `cards[0]` was led, of the card that wins. */
export function trickWinnerIndex(cards: Card[], trump: Trump): number {
  const led = effectiveSuit(cards[0] as Card, trump);
  let best = 0;
  for (let i = 1; i < cards.length; i++) {
    const c = cards[i] as Card;
    const b = cards[best] as Card;
    const cTrump = isTrump(c, trump);
    const bTrump = isTrump(b, trump);
    if (cTrump && !bTrump) best = i;
    else if (
      cTrump === bTrump &&
      (cTrump || effectiveSuit(c, trump) === led) &&
      strength(c, trump) > strength(b, trump)
    )
      best = i;
  }
  return best;
}
