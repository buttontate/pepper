import { describe, expect, it } from 'vitest';
import {
  applyAction,
  cardCode,
  gameFromDeal,
  parseCards,
  viewFor,
  type GameState,
  type Seat,
} from '../engine/index.ts';
import {
  CONTINUE,
  DEAL_A,
  bid,
  decide,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';
import { ruleOfThumb, ruleOfThumbAmong, seatsOfTrick } from './ruleOfThumb.ts';

/** Version 1 plays every seat from `g` to the end of the hand. Returns the cards in the order played, a gap between tricks. */
function playOut(g: GameState): { line: string; end: GameState } {
  const tricks: string[][] = [[]];
  while (g.hand.phase !== 'handEnd') {
    if (g.hand.toAct === null) {
      g = applyAction(g, CONTINUE);
      if (g.hand.phase === 'play') tricks.push([]);
      continue;
    }
    const action = ruleOfThumb(viewFor(g, g.hand.toAct));
    if (action.type === 'play') tricks[tricks.length - 1]!.push(cardCode(action.card));
    g = applyAction(g, action);
  }
  return { line: tricks.map((t) => t.join(' ')).join('  '), end: g };
}
const view = (g: GameState) => viewFor(g, g.hand.toAct as Seat);
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = () => run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));

describe('version 1 playing a card (7.3 "Playing a card")', () => {
  it('plays Deal A the way the rules say, card for card', () => {
    const { line, end } = playOut(table());
    expect(line).toBe('JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC  AD QD KC KS  AS KH JH AC');
    expect(end.hand.result).toMatchObject({ tricks: [5, 1], points: [4, 1] });
  });

  it('plays a whole hand from the deal, every decision its own (little pepper with a card, three players)', () => {
    const { line, end } = playOut(gameFromDeal({ hands: DEAL_A, dealer: 3, human: null }));
    expect(line).toBe('JS 10S 9C  JC QS 10D  AH QH 10C  AS KH QC  KS KD KC  9S AD AC');
    expect(end.hand.result).toMatchObject({
      bidder: 0,
      bid: 6,
      trump: 0,
      mode: 'card',
      letGo: false,
      tricks: [6, 0],
      points: [7, -7],
    });
  });

  it('leads its highest trump on the bidding side while the other team may hold one, then its highest card outside trump', () => {
    expect(ruleOfThumb(view(table()))).toEqual(play(0, 'JS'));
    const drawn = playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D'); // every trump is now played or in South's hand
    expect(ruleOfThumb(view(run(drawn, CONTINUE)))).toEqual(play(0, 'AH'));
  });

  it('leads an ace on the other team, else the lowest card of its longest suit', () => {
    const westLeads = run(playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC'), CONTINUE);
    expect(ruleOfThumb(view(westLeads))).toEqual(play(1, 'AD'));
    // At no trump the bidder's left leads. North holds KH AH JD QD KD AD: the ace of hearts before the ace of diamonds.
    const hands = ['9S 10S 9H 10H 9D 10D', 'JS QS KS AS JH QH', 'KH AH JD QD KD AD', '9C 10C JC QC KC AC'].map((h) =>
      parseCards(h),
    );
    const northLeads = view(
      run(
        gameFromDeal({ hands, dealer: 0, human: null }),
        bid(1, 4),
        pass(2),
        pass(3),
        pass(0),
        trump(1, 4),
        partner(1, 'together'),
        opinion(2, 'yes'),
        decide(0, true),
      ),
    );
    expect(ruleOfThumb(northLeads)).toEqual(play(2, 'AH'));
    const noAce = northLeads.legal.filter((a) => a.type === 'play' && a.card % 6 !== 5);
    expect(ruleOfThumbAmong(northLeads, noAce)).toEqual(play(2, 'JD')); // diamonds is the longest suit; its lowest card that is offered
  });

  it('follows with its lowest card when its partner is winning, else its lowest card that wins, else its lowest card', () => {
    const second = run(table(), play(0, 'JS'));
    expect(ruleOfThumb(view(second))).toEqual(play(1, '10S')); // cannot beat the right bower
    expect(ruleOfThumb(view(run(second, play(1, '10S'))))).toEqual(play(2, '9S')); // partner is winning; must follow
    const ruff = run(
      playCards(table(), 'JS 10S 9S 9C  JC QS 9H 10D  AH QH 10H 10C  9D KD JD QC'),
      CONTINUE,
      play(1, 'AD'),
      play(2, 'QD'),
      play(3, 'KC'),
    );
    expect(ruleOfThumb(view(ruff))).toEqual(play(0, 'KS')); // the lower of two trumps that win
  });

  it('counts a card outside trump as lower than any trump, then goes by rank ("Lowest")', () => {
    const v = view(run(table(), play(0, 'JS'), play(1, '10S'), play(2, '9S'))); // East holds no spade: any card
    expect(ruleOfThumb(v)).toEqual(play(3, '9C'));
    expect(ruleOfThumbAmong(v, [play(3, 'AC'), play(3, '10D')])).toEqual(play(3, '10D'));
  });

  it('knows who played each card of a trick, a seat that sits out being skipped', () => {
    expect([seatsOfTrick(3, 4, null), seatsOfTrick(1, 3, 2), seatsOfTrick(0, 2, 1), seatsOfTrick(2, 0, null)]).toEqual([
      [3, 0, 1, 2],
      [1, 3, 0],
      [0, 2],
      [],
    ]);
  });
});
