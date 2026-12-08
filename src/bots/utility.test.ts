// src/bots/utility.test.ts
import { describe, expect, it } from 'vitest';
import { TUNING } from './tuning.ts';
import {
  corrected,
  gameTable,
  letGoGame,
  letGoValue,
  madeTable,
  playedGame,
  playedValue,
  shiftFor,
  valueTable,
  type Stakes,
} from './utility.ts';

const south4 = (scores: [number, number], team: 0 | 1 = 0): Stakes => ({ bid: 4, bidder: 0, scores, team });

describe('what an option is worth (7.4 "What is maximised")', () => {
  it('is the points for the side less the points for the other side, by the table in 5.10', () => {
    expect(valueTable(south4([0, 0]))).toEqual([-10, -9, -8, -7, 2, 3, 8]); // set with 3: -4 and +3; made with 6: +4 and -4
    expect(valueTable(south4([0, 0], 1))).toEqual([10, 9, 8, 7, -2, -3, -8]);
    expect(valueTable({ bid: 6, bidder: 1, scores: [0, 0], team: 1 })).toEqual([-14, -14, -14, -14, -14, -14, 14]);
    expect(valueTable({ bid: 7, bidder: 1, scores: [0, 0], team: 0 })).toEqual([28, 28, 28, 28, 28, 28, -28]);
    expect([
      letGoValue(south4([0, 0])),
      letGoValue(south4([0, 0], 1)),
      letGoValue({ bid: 7, bidder: 3, scores: [0, 0], team: 1 }),
    ]).toEqual([4, -4, 14]);
  });

  it('scores the game apart, 1 for winning it and -1 for losing it, when a side can reach 30 on this hand', () => {
    expect(gameTable(south4([0, 0]))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect([valueTable(south4([26, 10])), gameTable(south4([26, 10]))]).toEqual([
      [-10, -9, -8, -7, 2, 3, 8],
      [0, 0, 0, 0, 1, 1, 1],
    ]);
    expect([letGoValue(south4([26, 10])), letGoGame(south4([26, 10])), letGoGame(south4([26, 10], 1))]).toEqual([
      4, 1, -1,
    ]);
    expect(gameTable(south4([28, 29]))).toEqual([-1, -1, -1, -1, 1, 1, 1]); // set with 3: 24 to 32, the other team wins
    expect(playedGame(south4([26, 28]), 4)).toBe(0); // 30 all is a tie, and a tie plays on (5.11 rule 2)
    expect([playedValue(south4([-40, 3]), 3), playedGame(south4([-40, 3]), 3)]).toEqual([-7, 0]); // far below zero changes nothing
  });

  it('knows when a bid is made', () => {
    expect([madeTable(4), madeTable(6), madeTable(7)]).toEqual([
      [0, 0, 0, 0, 1, 1, 1],
      [0, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 1],
    ]);
  });

  it('corrects the known bias by mixing in the result one trick away (7.4 "Known bias")', () => {
    const table = valueTable(south4([0, 0]));
    expect(corrected(table, 4, 0.5)).toBe(-2.5); // half of +2, half of -7
    expect(corrected(table, 4, 0)).toBe(2);
    expect(corrected(table, 0, 0.5)).toBe(-10); // there is no trick lower than none
    expect(corrected(table, 5, -0.5)).toBe(5.5); // half of +3, half of +8
    expect(corrected(table, 6, -0.5)).toBe(8); // and none higher than six
    expect(corrected(madeTable(6), 6, 0.25)).toBe(0.75);
    expect([shiftFor('together', TUNING), shiftFor('card', TUNING), shiftFor('alone', TUNING)]).toEqual([
      TUNING.shiftTogether,
      TUNING.shiftCard,
      TUNING.shiftAlone,
    ]);
  });
});
