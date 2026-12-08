import { describe, expect, it } from 'vitest';
import { NO_TRUMP, parseCards } from './cards.ts';
import { legalCards, trickWinnerIndex } from './tricks.ts';

const S = 0,
  H = 1,
  C = 3;
const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe('following suit', () => {
  it('lets the leader lead any card (5.9 rule 3)', () => {
    expect(legalCards(parseCards('JC KC 9H'), null, S)).toEqual(sorted('JC KC 9H'));
  });
  it('makes a player follow the suit led when they can (5.9 rule 5)', () => {
    expect(legalCards(parseCards('KC 9H AH 9D'), H, S)).toEqual(sorted('9H AH'));
    expect(legalCards(parseCards('KC 9D'), H, S)).toEqual(sorted('KC 9D'));
  });
  it('counts the left bower as trump when following (5.9 rule 5, 5.3 rule 2)', () => {
    expect(legalCards(parseCards('JC KC 9H'), C, S)).toEqual(sorted('KC')); // clubs led: the jack of clubs is not a club
    expect(legalCards(parseCards('JC 9H 9D'), C, S)).toEqual(sorted('JC 9H 9D')); // no club to follow with
    expect(legalCards(parseCards('JC 9H 9D'), S, S)).toEqual(sorted('JC')); // spades led: the left bower must follow
    expect(legalCards(parseCards('JC KC 9H'), C, NO_TRUMP)).toEqual(sorted('JC KC'));
  });
});

describe('winning a trick', () => {
  it('gives the trick to the highest trump (5.9 rule 6)', () => {
    expect(trickWinnerIndex(parseCards('KH AH 9S QH'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('AD JC JS KD'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('AS JC 9S'), S)).toBe(1);
  });
  it('gives it to the highest card of the suit led when no trump is played (5.9 rule 6)', () => {
    expect(trickWinnerIndex(parseCards('10D AC KD AH'), S)).toBe(2);
    expect(trickWinnerIndex(parseCards('10D AC KD AS'), NO_TRUMP)).toBe(2);
    expect(trickWinnerIndex(parseCards('9H AC AD'), NO_TRUMP)).toBe(0);
  });
});
