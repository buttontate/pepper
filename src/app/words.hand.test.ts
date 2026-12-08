// src/app/words.hand.test.ts
import { describe, expect, it } from 'vitest';
import { gameFromDeal, viewFor, type GameState, type HandResult } from '../engine/index.ts';
import {
  CONTINUE,
  DEAL_A,
  LINE_4_2,
  bid,
  decide,
  discard,
  handover,
  opinion,
  partner,
  pass,
  play,
  playCards,
  run,
  southBids,
  trump,
} from '../engine/testkit.ts';
import {
  CANNOT_SAVE_LINE,
  FALLBACK_LINE,
  HAND_OVER_RULE,
  SAFARI_LIMITS,
  TAP_TO_CARRY_ON,
  abandonLine,
  differentRulesLine,
  gameOverLine,
  happened,
  resultWords,
  scoreLine,
  scoreSheetRow,
  thisHandLines,
  versionLine,
  whereThingsStand,
} from './words.ts';

const base: HandResult = {
  number: 1,
  dealer: 3,
  bidder: 0,
  bid: 4,
  forced: false,
  trump: 0,
  mode: 'together',
  letGo: false,
  tricks: [5, 1],
  stoppedEarly: false,
  points: [4, 1],
  scoresAfter: [4, 1],
};
const result = (over: Partial<HandResult>): HandResult => ({ ...base, ...over });
const both = (r: HandResult, lastWinner: 0 | 1 | 2 | 3 | null = 0) => {
  const w = resultWords(r, lastWinner);
  return [w.bidding, w.other];
};
const view = (g: GameState) => viewFor(g, 0);
/** South bids 4 in spades with partner along; the other team plays. South is to lead. */
const table = (scores?: [number, number]) =>
  run(southBids(4, 0, { scores }), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
/** South bids 4 in spades and takes a card; the other team plays. South is to lead. */
const alone = () =>
  run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'), opinion(1, 'maybe'), decide(3, true));

describe('the hand result in words (6.4, 5.10)', () => {
  it('says what each side did and scored', () => {
    expect(both(result({}))).toEqual(['You bid 4 and took 5: +4', 'West and East took 1 trick: +1']); // example 1
    expect(both(result({ tricks: [4, 2], points: [4, 2] }))).toEqual([
      'You bid 4 and took 4: +4',
      'West and East took 2 tricks: +2',
    ]); // example 2
  });
  it('covers a set, a shut-out and a hand that was let go', () => {
    expect(both(result({ tricks: [3, 3], points: [-4, 3] }))).toEqual([
      'You bid 4 and took 3, set: \u22124',
      'West and East took 3 tricks: +3',
    ]); // example 4
    expect(both(result({ tricks: [6, 0], points: [4, -4] }))).toEqual([
      'You bid 4 and took 6: +4',
      'West and East played and took no tricks: \u22124',
    ]); // example 3
    expect(both(result({ bid: 5, letGo: true, tricks: [0, 0], points: [5, 0] }), null)).toEqual([
      'You bid 5: +5',
      'West and East let you have it: no change',
    ]); // example 6
    expect(both(result({ bidder: 1, bid: 3, tricks: [4, 2], points: [4, -3] }))).toEqual([
      'West bid 3 and took 2, set: \u22123',
      'You and North took 4 tricks: +4',
    ]); // example 5
    expect(
      both(result({ bidder: 3, bid: 7, mode: 'alone', letGo: true, tricks: [0, 0], points: [0, 14] }), null),
    ).toEqual(['East bid big pepper: +14', 'You and North let East have it: no change']); // example 11
    expect(both(result({ bidder: 2, bid: 6, letGo: true, tricks: [0, 0], points: [7, 0] }), null)).toEqual([
      'North bid little pepper: +7',
      'West and East let North have it: no change',
    ]); // example 16
  });
  it('covers peppers made and set, with the reason the hand stopped', () => {
    expect(both(result({ bidder: 2, bid: 6, tricks: [2, 1], stoppedEarly: true, points: [-7, 7] }), 3)).toEqual([
      'North bid little pepper, set: \u22127',
      'East won the third trick, so the pepper is set and the hand stops there: +7', // example 8
    ]);
    expect(
      both(result({ bidder: 3, bid: 7, mode: 'alone', tricks: [1, 0], stoppedEarly: true, points: [14, -14] }), 0),
    ).toEqual([
      'East bid big pepper, set: \u221214',
      'You won the first trick, so the pepper is set and the hand stops there: +14', // example 10
    ]);
    expect(both(result({ bid: 6, tricks: [5, 1], points: [-7, 7] }), 1)).toEqual([
      'You bid little pepper, set: \u22127',
      'West won the sixth trick, so the pepper is set: +7',
    ]);
    expect(both(result({ bidder: 3, bid: 7, mode: 'alone', tricks: [0, 6], points: [-14, 14] }))).toEqual([
      'East bid big pepper and took 6: +14',
      'You and North played and took no tricks: \u221214',
    ]); // example 9
  });
  it('gives the new totals, a tie at 30 or more, and the one button', () => {
    expect(resultWords(result({ scoresAfter: [18, 10] }), 0)).toMatchObject({
      tie: null,
      totals: 'Us 18 \u00b7 Them 10',
      next: 'Next hand',
    });
    expect(resultWords(result({ scoresAfter: [31, 31] }), 0)).toMatchObject({
      tie: 'Tied at 31: one more hand',
      next: 'Next hand',
    });
    expect(resultWords(result({ scoresAfter: [29, 29] }), 0).tie).toBeNull();
    expect(resultWords(result({ scoresAfter: [32, 31] }), 0)).toMatchObject({ tie: null, next: 'See result' });
    expect(resultWords(result({ scoresAfter: [-12, 5] }), 0).totals).toBe('Us \u221212 \u00b7 Them 5');
    expect(scoreLine([14, 9])).toBe('Us 14 \u00b7 Them 9');
  });
  it('names the winners when the game is over', () => {
    expect(gameOverLine([32, 31], 0)).toBe('You and North win the game, 32 to 31.');
    expect(gameOverLine([-3, 30], 1)).toBe('West and East win the game, 30 to \u22123.');
  });
  it('writes one line of the score sheet for each hand (6.1 item 7)', () => {
    expect(scoreSheetRow(result({ tricks: [4, 2], points: [4, 2], scoresAfter: [18, 10] }))).toEqual({
      hand: '1',
      bid: 'You bid 4 in spades',
      result: 'made',
      us: '18 (+4)',
      them: '10 (+2)',
    });
    expect(
      scoreSheetRow(
        result({
          number: 7,
          bidder: 3,
          bid: 5,
          trump: 4,
          mode: 'card',
          tricks: [2, 4],
          points: [2, -5],
          scoresAfter: [9, -3],
        }),
      ),
    ).toEqual({
      hand: '7',
      bid: 'East bid 5 at no trump, alone',
      result: 'set',
      us: '9 (+2)',
      them: '\u22123 (\u22125)',
    });
    expect(
      scoreSheetRow(
        result({
          bidder: 1,
          bid: 7,
          trump: 1,
          mode: 'alone',
          letGo: true,
          tricks: [0, 0],
          points: [0, 14],
          scoresAfter: [4, 16],
        }),
      ),
    ).toEqual({
      hand: '1',
      bid: 'West bid big pepper in hearts, alone',
      result: 'let go',
      us: '4 (no change)',
      them: '16 (+14)',
    });
  });
});

describe('where things stand (6.5)', () => {
  it('gives the score, the bid and whose turn it is', () => {
    expect(whereThingsStand(view(gameFromDeal({ hands: DEAL_A, dealer: 3 })))).toBe(
      'Us 0, Them 0. No bid yet. Your turn.',
    );
    expect(
      whereThingsStand(
        view(run(gameFromDeal({ hands: DEAL_A, dealer: 0, scores: [14, 9] }), pass(1), pass(2), bid(3, 4))),
      ),
    ).toBe('Us 14, Them 9. East bid 4. Your turn.');
    expect(whereThingsStand(view(playCards(table([14, 9]), 'JC 10S 9S 9C  9D AD')))).toBe(
      "Us 14, Them 9. You bid 4 in spades. North's turn.",
    );
    const eastAlone = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2, scores: [-2, 28] }),
      bid(3, 5),
      pass(0),
      pass(1),
      pass(2),
      trump(3, 4),
      partner(3, 'card'),
      discard(3, '10D'),
      handover(1, 'AD'),
    );
    expect(whereThingsStand(view(eastAlone))).toBe("Us \u22122, Them 28. East bid 5 at no trump, alone. North's turn.");
    expect(whereThingsStand(view(playCards(table(), 'JC 10S 9S 9C')))).toBe(
      'Us 0, Them 0. You bid 4 in spades. You won the trick.',
    );
    expect(whereThingsStand(view(run(playCards(table(), LINE_4_2), CONTINUE)))).toBe(
      'Us 4, Them 2. You bid 4 in spades. The hand is over.',
    );
    expect(TAP_TO_CARRY_ON).toBe('Tap to carry on.');
  });
});

describe('this hand (6.8)', () => {
  it('lists the calls, trump, the cards that changed hands, the talk and each finished trick, in order', () => {
    const g = run(alone(), play(0, 'JC'), play(1, '10S'), play(3, '9C'), CONTINUE, play(0, 'JS'));
    expect(thisHandLines(view(g))).toEqual([
      'You bid 4.',
      'West passed.',
      'North passed.',
      'East passed.',
      'You named spades.',
      'You take a card. North sits out.',
      'You discarded the 9 of diamonds.',
      'North handed you the 9 of spades.',
      'West: maybe',
      "East: we'll play",
      'Trick 1: You led J\u2663\uFE0E, West 10\u2660\uFE0E, East 9\u2663\uFE0E. You won.',
    ]);
  });
  it('shows the human only what a player in that seat would know', () => {
    const northBids = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }),
      pass(0),
      pass(1),
      bid(2, 5),
      pass(3),
      trump(2, 1),
      partner(2, 'card'),
      discard(2, '9S'),
      handover(0, 'AH'),
    );
    expect(thisHandLines(view(northBids))).toEqual([
      'You passed.',
      'West passed.',
      'North bid 5.',
      'East passed.',
      'North named hearts.',
      'North takes a card. You sit out.',
      'You handed North the ace of hearts.',
    ]);
    const eastBids = run(
      gameFromDeal({ hands: DEAL_A, dealer: 3 }),
      pass(0),
      pass(1),
      pass(2),
      bid(3, 3),
      trump(3, 3),
      partner(3, 'card'),
      discard(3, '10D'),
      handover(1, 'AD'),
    );
    expect(thisHandLines(view(eastBids))).toEqual([
      'You passed.',
      'West passed.',
      'North passed.',
      'East bid 3, as the dealer must.',
      'East named clubs.',
      'Clubs are trump, so the hand must be played.',
      'East takes a card. West sits out.',
    ]);
  });
});

describe('what just happened (6.3, 6.7)', () => {
  const step = (before: GameState | null, after: GameState) =>
    happened(before === null ? null : view(before), view(after));
  it("announces a computer bidder's trump and its choice of partner or alone (6.3 step 3)", () => {
    const bidDone = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), pass(1), pass(2), bid(3, 3));
    const named = run(bidDone, trump(3, 4));
    expect(step(bidDone, named)).toEqual(['East named no trump.', 'You lead.']);
    expect(step(named, run(named, partner(3, 'together')))).toEqual(['East brings West along.']);
    expect(step(named, run(named, partner(3, 'card')))).toEqual(['East takes a card. West sits out.']);
    expect(step(bidDone, run(bidDone, trump(3, 3)))).toEqual([
      'East named clubs.',
      'Clubs are trump, so the hand must be played.',
    ]);
    const big = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), pass(0), bid(1, 7), pass(2), pass(3));
    expect(step(big, run(big, trump(1, 1)))).toEqual(['West named hearts.', 'West plays alone. East sits out.']);
  });
  it('announces the talk, each card, the trick, the result and the next hand', () => {
    const declared = run(southBids(4, 0), partner(0, 'together'));
    const said = run(declared, opinion(1, 'maybe'));
    expect(step(declared, said)).toEqual(['West: maybe']);
    const playing = run(said, decide(3, true));
    expect(step(said, playing)).toEqual(["East: we'll play"]);
    const led = run(playing, play(0, 'JC'));
    expect(step(playing, led)).toEqual(['You led the jack of clubs.']);
    const three = run(led, play(1, '10S'), play(2, '9S'));
    expect(step(led, three)).toEqual(['West played the 10 of spades.', 'North played the 9 of spades.']);
    expect(step(three, run(three, play(3, '9C')))).toEqual(['East played the 9 of clubs.', 'You won the trick.']);
    const last = playCards(table(), LINE_4_2);
    const scored = run(last, CONTINUE);
    expect(step(last, scored)).toEqual(['You bid 4 and took 4: +4.', 'West and East took 2 tricks: +2.']);
    expect(step(scored, run(scored, CONTINUE))).toEqual(['Hand 2. You dealt.']);
  });
});

describe('fixed lines of the other screens', () => {
  it('says when the hand in progress started under different rules (6.1 item 5)', () => {
    const table3 = { lowestBid: 3, noTrumpLead: 'left' } as const;
    expect(differentRulesLine(table3, table3)).toBeNull();
    expect(differentRulesLine(table3, { lowestBid: 1, noTrumpLead: 'left' })).toBe(
      "The hand in progress started under different rules. Lowest bid: 3. Who leads at no trump: the player to the bidder's left. Your changes apply from the next hand.",
    );
  });
  it('carries the lines the spec fixes (7.3, 7.4, 8.2, 9.4)', () => {
    expect(versionLine('0.1.0')).toBe('Version 0.1.0');
    expect(FALLBACK_LINE).toBe('The computer players are using their simpler method on this device.');
    expect(CANNOT_SAVE_LINE).toBe('Games cannot be saved on this device.');
    expect(HAND_OVER_RULE).toBe(
      'When you take a card, your partner hands you their highest trump, or failing that their highest card (an ace first), and sits out.',
    );
    expect(SAFARI_LIMITS).toEqual([
      'In Safari on iPhone, iPad or Mac, a game played in a browser tab can be deleted by Safari after about a week without a visit. Adding the app to the home screen, or to the Dock on a Mac, is what keeps a game.',
      'A game begun in Safari does not appear in the home-screen app. They are separate.',
    ]);
    expect(abandonLine([14, 9])).toBe('Start a new game? The game in progress will be abandoned at Us 14, Them 9.');
  });
});
