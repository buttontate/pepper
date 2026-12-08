export type Suit = 0 | 1 | 2 | 3;
export type Trump = Suit | 4;
export type Card = number;

export const NO_TRUMP = 4;

const RANK_LABELS = ['9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_LETTERS = ['S', 'H', 'D', 'C'];
const JACK = 2;

export function suitOf(card: Card): Suit {
  return Math.floor(card / 6) as Suit;
}

export function rankOf(card: Card): number {
  return card % 6;
}

export function cardCode(card: Card): string {
  return `${RANK_LABELS[rankOf(card)]}${SUIT_LETTERS[suitOf(card)]}`;
}

export function parseCard(code: string): Card {
  const rank = RANK_LABELS.indexOf(code.slice(0, -1));
  const suit = SUIT_LETTERS.indexOf(code.slice(-1));
  if (rank < 0 || suit < 0) throw new Error(`Not a card: "${code}"`);
  return suit * 6 + rank;
}

export function parseCards(codes: string): Card[] {
  return codes
    .split(/\s+/)
    .filter((code) => code !== '')
    .map(parseCard);
}

export function isRightBower(card: Card, trump: Trump): boolean {
  return trump !== NO_TRUMP && rankOf(card) === JACK && suitOf(card) === trump;
}

export function isLeftBower(card: Card, trump: Trump): boolean {
  return trump !== NO_TRUMP && rankOf(card) === JACK && suitOf(card) === 3 - trump;
}

export function isTrump(card: Card, trump: Trump): boolean {
  return trump !== NO_TRUMP && (suitOf(card) === trump || isLeftBower(card, trump));
}

export function effectiveSuit(card: Card, trump: Trump): Suit {
  return isLeftBower(card, trump) ? (trump as Suit) : suitOf(card);
}

export function strength(card: Card, trump: Trump): number {
  if (!isTrump(card, trump)) return rankOf(card);
  if (isRightBower(card, trump)) return 16;
  if (isLeftBower(card, trump)) return 15;
  return rankOf(card) < JACK ? 10 + rankOf(card) : 9 + rankOf(card);
}

export function sortHand(cards: Card[], trump: Trump | null): Card[] {
  const t: Trump = trump ?? NO_TRUMP;
  const group = (card: Card): number => (isTrump(card, t) ? -1 : suitOf(card));
  return [...cards].sort((a, b) => group(a) - group(b) || strength(b, t) - strength(a, t));
}
