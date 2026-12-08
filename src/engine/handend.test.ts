// src/engine/handend.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, IllegalActionError, applyAction, legalActions, newGame, setSettings } from './game.ts';
import { gameFromScores } from './setup.ts';
import {
  CONTINUE,
  LINE_4_2,
  LINE_6_0,
  SEED,
  bid,
  decide,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  southBids,
} from './testkit.ts';

type Opts = Parameters<typeof southBids>[2];
/** South bids `level` in spades with partner along, the other team plays, and `line` is played out. */
const played = (level: 4 | 5 | 6, line: string, opts?: Opts) =>
  run(
    playCards(run(southBids(level, 0, opts), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), line),
    CONTINUE,
  );

describe('the end of a hand', () => {
  it('scores a bid that was made, with a point a trick for the other team (5.10; example 2)', () => {
    const g = played(4, LINE_4_2);
    expect(g.hand.phase).toBe('handEnd');
    expect(g.hand.result).toEqual({
      number: 1,
      dealer: 3,
      bidder: 0,
      bid: 4,
      forced: false,
      trump: 0,
      mode: 'together',
      letGo: false,
      tricks: [4, 2],
      stoppedEarly: false,
      points: [4, 2],
      scoresAfter: [4, 2],
    });
    expect([g.scores, g.history, g.winner]).toEqual([[4, 2], [g.hand.result], null]);
    expect(legalActions(g)).toEqual([CONTINUE]);
  });

  it('sets a bid that fell short (5.10; example 4 with a bid of 5)', () => {
    expect(played(5, LINE_4_2).hand.result).toMatchObject({ tricks: [4, 2], points: [-5, 2] });
  });

  it('sets the other team when it plays and takes no trick (5.10; example 3)', () => {
    expect(played(4, LINE_6_0).hand.result).toMatchObject({ tricks: [6, 0], points: [4, -4] });
  });

  it('stops a pepper the moment the other team wins a trick (5.9 rule 8; as example 8, with South bidding)', () => {
    const g = played(6, 'JC 10S 9S 9C  JS QS 9H 10C  9D AD JD 10D'); // West wins the third trick
    expect(g.hand.phase).toBe('handEnd');
    expect(g.hand.result).toMatchObject({ bid: 6, tricks: [2, 1], stoppedEarly: true, points: [-7, 7] });
    expect(g.hand.hands.map((h) => h.length)).toEqual([3, 3, 3, 3]);
    expect(run(g, CONTINUE).hand.dealer).toBe(0); // the deal still passes to the left (5.4 rule 3)
  });

  it("plays a little pepper on when the bidder's partner wins a trick, and scores it made (5.9 rule 8; as example 7)", () => {
    // North wins the last two tricks with the queen and the jack of diamonds.
    const g = played(6, 'JC 10S 9S 9C  JS QS 9H 10C  AS AD 10H QC  KS KD JH KC  9D KH QD 10D  JD AC AH QH');
    expect([g.hand.tricks[4]?.winner, g.hand.tricks[5]?.winner]).toEqual([2, 2]);
    expect(g.hand.result).toMatchObject({ bid: 6, tricks: [6, 0], stoppedEarly: false, points: [7, -7] });
  });

  it('stops a big pepper at the first trick lost, and scores one that is made (5.9 rule 8; as examples 9 and 10)', () => {
    const lost = run(
      southBids(7, 0),
      opinion(1, 'yes'),
      decide(3, true),
      play(0, '9D'),
      play(1, 'AD'),
      play(3, '10D'),
      CONTINUE,
    );
    expect(lost.hand.result).toMatchObject({ mode: 'alone', tricks: [0, 1], stoppedEarly: true, points: [-14, 14] });
    // Three play. East throws the 10 of diamonds on the first trick, so South's 9 of diamonds wins the last.
    const made = run(
      playCards(
        run(southBids(7, 0), opinion(1, 'yes'), decide(3, true)),
        'JC 10S 10D  JS QS 9C  AS AD 10C  KS KD QC  AH KH KC  9D QH AC',
      ),
      CONTINUE,
    );
    expect(made.hand.result).toMatchObject({ tricks: [6, 0], stoppedEarly: false, points: [14, -14] });
  });
});

describe('the next hand', () => {
  it('passes the deal to the left, whether the hand was played or let go (5.4 rule 3)', () => {
    for (const ended of [
      played(4, LINE_4_2),
      run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false)),
    ]) {
      const next = run(ended, CONTINUE);
      expect([next.hand.number, next.hand.dealer, next.hand.phase, next.hand.toAct]).toEqual([2, 0, 'bidding', 1]);
      expect([...next.hand.hands.flat()].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
      // The second deal of the test seed: the generator moves on from hand to hand, whatever happened in the hand before (8.3).
      expect(next.hand.hands).toEqual([
        [2, 4, 8, 11, 13, 14],
        [3, 6, 10, 15, 18, 22],
        [0, 1, 7, 17, 19, 20],
        [5, 9, 12, 16, 21, 23],
      ]);
      expect(next.rng).toEqual([1021070034, 1817391051, 3011416784, 1534291058]);
      expect(run(next, pass(1)).hand.calls).toEqual([null, 'pass', null, null]); // calls are kept by seat, not in the order spoken
      expect(next.hand).toMatchObject({
        calls: [null, null, null, null],
        bid: null,
        bidder: null,
        forced: false,
        trump: null,
        mode: null,
        discard: null,
        handedOver: null,
        setAside: [],
        sittingOut: null,
        opinionBy: null,
        opinion: null,
        decisionBy: null,
        letGo: null,
        tricks: [],
        tricksWon: [0, 0],
        result: null,
      });
      expect(next.history).toHaveLength(1);
    }
  });
});

describe('the end of the game', () => {
  it('ends at 30 or more with the higher score winning (5.11 rules 1 and 4)', () => {
    const us = played(4, LINE_4_2, { scores: [28, 29] }); // 32 to 31
    expect([us.scores, us.winner, us.hand.phase]).toEqual([[32, 31], 0, 'handEnd']);
    const over = run(us, CONTINUE);
    expect([over.hand.phase, over.hand.toAct, legalActions(over)]).toEqual(['gameOver', null, []]);
    expect(() => applyAction(over, CONTINUE)).toThrow(IllegalActionError);
    const them = played(4, LINE_4_2, { scores: [10, 29] }); // the side that did not bid wins
    expect([them.scores, them.winner]).toEqual([[14, 31], 1]);
  });

  it('ends on a hand that is let go (5.11 rule 1)', () => {
    const won = run(southBids(5, 0, { scores: [25, 10] }), partner(0, 'together'), opinion(1, 'no'), decide(3, false));
    expect([won.scores, won.winner]).toEqual([[30, 10], 0]);
    expect(run(won, CONTINUE).hand.phase).toBe('gameOver');
  });

  it('plays another hand on a tie at 30 or more (5.11 rule 2)', () => {
    const tie = played(4, LINE_4_2, { scores: [26, 28] });
    expect([tie.scores, tie.winner]).toEqual([[30, 30], null]);
    expect(run(tie, CONTINUE).hand.phase).toBe('bidding');
  });

  it('has no lower limit on a score (5.11 rule 3)', () => {
    const g = played(5, LINE_4_2, { scores: [-40, 3] });
    expect([g.scores, g.winner]).toEqual([[-45, 5], null]);
  });
});

describe('changing a setting', () => {
  const other = { lowestBid: 1, noTrumpLead: 'bidder' } as const;

  it('takes effect from the next hand dealt, never in the hand in progress (5.12)', () => {
    let g = setSettings(southBids(4, 4), other); // a no-trump hand, mid-declaration
    expect([g.hand.phase, g.settings, g.hand.settings]).toEqual([
      'partner',
      other,
      { lowestBid: 3, noTrumpLead: 'left' },
    ]);
    g = run(g, partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(g.hand.toAct).toBe(1); // still the bidder's left
    const atResult = setSettings(
      run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false)),
      other,
    );
    const next = run(atResult, CONTINUE);
    expect(next.hand.settings).toEqual(other);
    expect(legalActions(next)[1]).toEqual(bid(1, 1));
    expect(legalActions(next)).toHaveLength(8);
  });

  it('does not count as a move and does not touch the state it was given', () => {
    const before = southBids(4, 0);
    const after = setSettings(before, other);
    expect([after.turn, after.settings, before.settings]).toEqual([
      before.turn,
      other,
      { lowestBid: 3, noTrumpLead: 'left' },
    ]);
  });

  it('keeps the bids of the hand in progress when the lowest bid changes during the bidding (11.1 item 1)', () => {
    const secondHand = run(southBids(4, 0), partner(0, 'together'), opinion(1, 'no'), decide(3, false), CONTINUE);
    expect(legalActions(setSettings(secondHand, other))).toEqual([
      pass(1),
      bid(1, 3),
      bid(1, 4),
      bid(1, 5),
      bid(1, 6),
      bid(1, 7),
    ]);
  });
});

describe('a game picked up from its score sheet (9.4)', () => {
  const sheet = played(4, LINE_4_2).history;
  const parts = {
    seed: SEED,
    settings: DEFAULT_SETTINGS,
    human: 0,
    scores: [12, 9],
    history: sheet,
    dealer: 2,
    handNumber: 5,
  } as const;

  it('deals the hand afresh with the same dealer, scores and score sheet', () => {
    const g = gameFromScores({ ...parts, scores: [12, 9] });
    expect([
      g.scores,
      g.history,
      g.hand.number,
      g.hand.dealer,
      g.hand.toAct,
      g.hand.phase,
      g.turn,
      g.winner,
      g.human,
    ]).toEqual([[12, 9], sheet, 5, 2, 3, 'bidding', 0, null, 0]);
    expect(g.hand.hands).toEqual(newGame({ seed: SEED, settings: DEFAULT_SETTINGS, human: 0 }).hand.hands);
    expect(legalActions(g)[0]).toEqual(pass(3));
  });

  it('refuses scores that already decide the game', () => {
    expect(() => gameFromScores({ ...parts, scores: [31, 9] })).toThrow();
    expect(gameFromScores({ ...parts, scores: [31, 31] }).winner).toBeNull();
  });
});
