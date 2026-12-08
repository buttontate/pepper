import { parseCards, type Call, type Trump } from '../engine/index.ts';
import { maskOf } from './bits.ts';

/** A hand written as card codes, as a mask. */
export const mask = (codes: string): number => maskOf(parseCards(codes));

/**
 * Reference hands for version 1 (spec 7.3). Each row: the hand; twice its count alone for spades, hearts, diamonds, clubs and
 * no trump when the bidder's left leads at no trump; the same when the bidder leads; its calls under the default settings as
 * first to speak, as forced dealer, with lowest bid 1, and over a bid of 4; the trump it names; its call as first to speak and
 * its trump when the bidder leads at no trump; then for each of the five trumps its discard, the card it hands over, and its opinion.
 */
// prettier-ignore
export const VECTORS: [string, number[], number[], Call[], Trump, Call, Trump, string, string, string][] = [
  ['JS JC AS KS AH 9D', [10, 1, 3, 8, 4], [10, 1, 3, 8, 6], [6, 6, 6, 6], 0, 6, 0, '9D 9D JC 9D 9D', 'JS AH 9D JC AS', 'yes maybe maybe yes yes'],
  ['QS 10S KH QH AD KD', [4, 4, 1, 0, 2], [4, 4, 1, 0, 5], [3, 3, 3, 'pass'], 0, 3, 4, 'QH 10S 10S 10S 10S', 'QS KH AD AD AD', 'maybe maybe maybe maybe yes'],
  ['9S JH 10H 9H QD JD', [-1, 6, 5, -3, 0], [-1, 6, 5, -3, 0], [4, 4, 4, 'pass'], 1, 4, 1, 'JD 9S 9S 9S 9S', '9S JH JD QD QD', 'no yes yes no no'],
  ['AC KC QC 10C 9C 10D', [-1, -1, 1, 6, 2], [-1, -1, 1, 6, 5], [4, 4, 4, 'pass'], 3, 4, 3, '10D 10D 9C 10D 10D', 'AC AC 10D AC AC', 'maybe maybe maybe yes yes'],
  ['JS JC AS KS QS 10S', [12, -1, -1, 5, 2], [12, -1, -1, 5, 5], [7, 7, 7, 7], 0, 7, 0, '10S JC JC 10S JC', 'JS AS AS JC AS', 'yes maybe maybe yes yes'],
  ['AS KS QS AH KH QH', [6, 6, 1, 1, 4], [6, 6, 1, 1, 10], [4, 4, 4, 'pass'], 0, 6, 4, 'QH QS QS QS QS', 'AS AH AS AS AS', 'yes yes maybe maybe yes'],
  ['AS 9S AH 9H AD AC', [7, 7, 5, 5, 8], [7, 7, 5, 5, 8], [5, 5, 5, 5], 4, 5, 4, '9H 9S 9S 9S 9S', 'AS AH AD AC AS', 'maybe maybe maybe maybe yes'],
  ['AH 9H AD 9D AC 9C', [3, 5, 5, 5, 6], [3, 5, 5, 5, 6], [4, 4, 4, 'pass'], 4, 4, 4, '9H 9D 9H 9H 9H', 'AH AH AD AC AH', 'maybe maybe maybe maybe yes'],
  ['9S 10S 9H 10H 9D 10D', [1, 1, 1, -3, 0], [1, 1, 1, -3, 0], ['pass', 3, 1, 'pass'], 0, 'pass', 0, '9H 9S 9S 9S 9S', '10S 10H 10D 10S 10S', 'no no no no no'],
  ['JH JD AH KH 9S 9C', [1, 8, 6, 1, 2], [1, 8, 6, 1, 4], [5, 5, 5, 5], 1, 5, 1, 'JD 9S 9S 9S 9S', '9S JH JD 9C AH', 'maybe yes yes maybe yes'],
  ['JD AD KD QD 10D 9C', [-1, 1, 7, 1, 2], [-1, 1, 7, 1, 5], [4, 4, 4, 'pass'], 2, 4, 2, '9C 9C 9C 10D 9C', 'AD JD JD 9C AD', 'maybe maybe yes maybe yes'],
  ['JS AS 9H 10H QD KC', [2, 3, 1, 3, 2], [2, 3, 1, 3, 2], ['pass', 3, 2, 'pass'], 1, 'pass', 1, 'QD QD KC QD QD', 'JS 10H QD JS AS', 'yes maybe maybe yes yes'],
  ['JS JC AS 9H 10H QH', [6, 5, -1, 5, 2], [6, 5, -1, 5, 2], [4, 4, 4, 'pass'], 0, 4, 0, '9H JC JC 9H JC', 'JS QH AS JC AS', 'yes maybe maybe yes yes'],
  ['AS KS 9H AD KD 10D', [3, 4, 7, 2, 4], [3, 4, 7, 2, 8], [4, 4, 4, 'pass'], 2, 5, 4, '9H KS 9H 9H 9H', 'AS 9H AD AS AS', 'maybe maybe yes maybe yes'],
  ['JC AC KC AS KS 9H', [8, 4, 2, 8, 4], [8, 4, 2, 8, 8], [5, 5, 5, 5], 0, 5, 0, '9H KS 9H 9H 9H', 'JC 9H AS JC AS', 'yes maybe maybe yes yes'],
  ['JS 9S AH 10H AD 9D', [6, 3, 3, 3, 4], [6, 3, 3, 3, 4], [4, 4, 4, 'pass'], 0, 4, 0, '10H 9S 9S 9S 9S', 'JS AH AD JS AH', 'yes maybe maybe maybe yes'],
];
