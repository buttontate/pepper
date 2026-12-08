// src/app/words.test.ts
import { describe, expect, it } from 'vitest';
import { NO_TRUMP, gameFromDeal, parseCard, parseCards, viewFor, type Bid, type Trump } from '../engine/index.ts';
import { DEAL_A, bid, decide, opinion, partner, pass, play, run, southBids, trump } from '../engine/testkit.ts';
import {
  BIG_PEPPER_ALONE,
  BRING_PARTNER,
  MUST_PLAY_CLUBS,
  ONE_CALL_EACH,
  PASS,
  TAKE_A_CARD,
  TAKE_A_CARD_NOTE,
  bidButton,
  bidPrompt,
  bowerMark,
  callText,
  cardName,
  dealsLine,
  decideOptions,
  decisionSaid,
  opinionLine,
  opinionSaid,
  pepperConfirm,
  promptLine,
  seatLabel,
  seatName,
  seatNotes,
  seatSpeech,
  trumpButton,
  bidToBeat,
  scoreLine,
  scoreParts,
  seatNoteItems,
  teamOf,
  trumpKey,
  trumpLine,
  trumpLineParts,
  trumpNote,
  whyNotPlayable,
} from './words.ts';
import { firstToSpeak, forcedDealer, midTrick, southDecides, southSitsOut, southToLead } from './states.ts';

const S = 0,
  H = 1,
  C = 3;
const c = parseCard;
const DEFAULTS = { lowestBid: 3, noTrumpLead: 'left' } as const;
/** Deal A, East dealing: West bids `level`, the others pass, West names `t` and brings East along. North has said `said`. */
const westBids = (level: Bid, t: Trump, scores: [number, number], said: 'yes' | 'maybe' | 'no' = 'maybe') =>
  run(
    gameFromDeal({ hands: DEAL_A, dealer: 3, scores }),
    pass(0),
    bid(1, level),
    pass(2),
    pass(3),
    trump(1, t),
    ...(level === 7 ? [] : [partner(1, 'together')]),
    opinion(2, said),
  );

describe('names', () => {
  it('names the seats as the sketches do (6.2)', () => {
    expect([0, 1, 2, 3].map((s) => seatName(s as 0))).toEqual(['You', 'West', 'North', 'East']);
    expect([0, 1, 2, 3].map((s) => seatLabel(s as 0))).toEqual(['You', 'West', 'North (partner)', 'East']);
  });
  it('gives every card a spoken name, with both bowers marked (6.2, 6.7)', () => {
    expect(cardName(c('JS'), S)).toBe('Jack of spades, right bower');
    expect(cardName(c('JC'), S)).toBe('Jack of clubs, left bower');
    expect(cardName(c('9H'), S)).toBe('9 of hearts');
    expect(cardName(c('JC'), H)).toBe('Jack of clubs');
    expect(cardName(c('JS'), NO_TRUMP)).toBe('Jack of spades');
    expect(cardName(c('JS'), null)).toBe('Jack of spades');
    expect(['10D', 'QC', 'KH', 'AS'].map((code) => cardName(c(code), null))).toEqual([
      '10 of diamonds',
      'Queen of clubs',
      'King of hearts',
      'Ace of spades',
    ]);
    expect([
      bowerMark(c('JS'), S),
      bowerMark(c('JC'), S),
      bowerMark(c('AS'), S),
      bowerMark(c('JS'), NO_TRUMP),
      bowerMark(c('JS'), null),
    ]).toEqual(['Right', 'Left', null, null, null]);
  });
});

describe('bidding words (6.3 step 2)', () => {
  it('labels the bid buttons, the peppers with their promise and value', () => {
    expect(([1, 2, 3, 4, 5] as Bid[]).map((b) => bidButton(b))).toEqual(
      ['1', '2', '3', '4', '5'].map((label) => ({ label, note: null })),
    );
    expect(bidButton(6)).toEqual({ label: 'Little pepper', note: 'all six tricks \u00b7 7' });
    expect(bidButton(7)).toEqual({ label: 'Big pepper', note: 'all six, alone \u00b7 14' });
    expect([PASS, ONE_CALL_EACH]).toEqual(['Pass', 'One call each.']);
    expect([callText('pass'), callText(3), callText(6), callText(7)]).toEqual([
      'passed',
      'bid 3',
      'bid little pepper',
      'bid big pepper',
    ]);
  });
  it('names the bid to beat and says one call each', () => {
    const open = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    expect(bidPrompt(viewFor(open, 0))).toEqual(['No bid yet.', 'Your call.', 'One call each.']);
    const afterEast = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), bid(3, 4));
    expect(bidPrompt(viewFor(afterEast, 0))).toEqual(['East bid 4.', 'Your call.', 'One call each.']);
    const pepper = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), bid(2, 6), pass(3));
    expect(bidPrompt(viewFor(pepper, 0))[0]).toBe('North bid little pepper.');
  });
  it('says why the forced dealer has no Pass', () => {
    const forced = run(gameFromDeal({ hands: DEAL_A, dealer: 0 }), pass(1), pass(2), pass(3));
    expect(bidPrompt(viewFor(forced, 0))).toEqual([
      'You are the dealer and the others all passed, so you must bid.',
      'One call each.',
    ]);
  });
  it('spells out the stakes before a pepper is bid, by the scoring table (5.10)', () => {
    expect(pepperConfirm(6)).toEqual({
      stakes:
        'Little pepper: your side must take all six tricks. Make it and you gain 7 and they lose 7. Lose one trick and you lose 7 and they gain 7.',
      confirm: 'Bid little pepper',
      back: 'Back',
    });
    expect(pepperConfirm(7)).toEqual({
      stakes:
        'Big pepper: you play alone and must take all six tricks. Make it and you gain 14 and they lose 14. Lose one trick and you lose 14 and they gain 14.',
      confirm: 'Bid big pepper',
      back: 'Back',
    });
  });
});

describe("the bidder's declaration in words (6.3 step 3)", () => {
  it('says what no trump and clubs change, under the current setting', () => {
    expect(trumpNote(NO_TRUMP, DEFAULTS)).toBe('West leads');
    expect(trumpNote(NO_TRUMP, { lowestBid: 3, noTrumpLead: 'bidder' })).toBe('You lead');
    expect(trumpNote(C, DEFAULTS)).toBe('they must play');
    expect([trumpNote(S, DEFAULTS), trumpNote(H, DEFAULTS), trumpNote(2, DEFAULTS)]).toEqual([null, null, null]);
  });
  it('explains taking a card word for word', () => {
    expect([BRING_PARTNER, TAKE_A_CARD]).toEqual(['Bring partner along', 'Take a card']);
    expect(TAKE_A_CARD_NOTE).toBe(
      'Your partner hands you their highest trump, or failing that their highest card, and sits out. You discard first.',
    );
    expect(BIG_PEPPER_ALONE).toBe('Big pepper: you play alone. No card is passed and your partner sits out.');
  });
});

describe('play it or let them have it in words (6.3 step 5)', () => {
  const line = (choice: { label: string; outcome: string }) => `${choice.label}: ${choice.outcome}`;
  it('writes the outcome under each button for a bid of 4, with the total', () => {
    const options = decideOptions(viewFor(westBids(4, S, [14, 23]), 0));
    expect(line(options.play)).toBe('Play the hand: 1 point a trick. Take none and lose 4. Set them and they lose 4.');
    expect(line(options.letGo)).toBe('Let them have it: Them +4, to 27. Us no change.');
  });
  it('writes them for a little pepper and a big pepper', () => {
    const little = decideOptions(viewFor(westBids(6, S, [9, 14]), 0));
    expect(line(little.play)).toBe(
      'Play the hand: take one trick and you gain 7 and they lose 7. Take none and you lose 7 and they gain 7.',
    );
    expect(line(little.letGo)).toBe('Let them have it: Them +7, to 21. Us no change.');
    const big = decideOptions(viewFor(westBids(7, H, [9, 3]), 0));
    expect(line(big.play)).toBe(
      'Play the hand: take one trick and you gain 14 and they lose 14. Take none and you lose 14 and they gain 14.',
    );
    expect(line(big.letGo)).toBe('Let them have it: Them +14, to 17. Us no change.');
  });
  it('says so when letting it go would end the game', () => {
    expect(line(decideOptions(viewFor(westBids(4, S, [14, 26]), 0)).letGo)).toBe(
      'Let them have it: Them +4, to 30: they win the game.',
    );
    expect(line(decideOptions(viewFor(westBids(3, S, [31, 31]), 0)).letGo)).toBe(
      'Let them have it: Them +3, to 34: they win the game.',
    );
    expect(line(decideOptions(viewFor(westBids(3, S, [-12, 26]), 0)).letGo)).toBe(
      'Let them have it: Them +3, to 29. Us no change.',
    );
  });
  it("gives North's opinion and the computer players' talk", () => {
    expect([opinionLine('yes'), opinionLine('maybe'), opinionLine('no')]).toEqual([
      'I think I can take one',
      'Maybe',
      "I've got nothing",
    ]);
    expect([opinionSaid(1, 'maybe'), opinionSaid(1, 'yes'), opinionSaid(3, 'no')]).toEqual([
      'West: maybe',
      'West: I think I can take one',
      "East: I've got nothing",
    ]);
    expect([decisionSaid(3, true), decisionSaid(3, false)]).toEqual(["East: we'll play", 'East: you can have it']);
    expect([decisionSaid(0, true), decisionSaid(0, false)]).toEqual([
      'You chose to play the hand.',
      'You let them have it.',
    ]);
    expect(MUST_PLAY_CLUBS).toBe('Clubs are trump, so the hand must be played.');
  });
});

describe('the lines on the table (6.2)', () => {
  /** South bids 4 in spades with partner along; the other team plays. South is to lead. */
  const table = () => run(southBids(4, S), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
  it('explains why a card cannot be played, with the left bower in mind', () => {
    const hearts = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2 }),
      pass(3),
      pass(0),
      bid(1, 3),
      pass(2),
      trump(1, 2),
      partner(1, 'together'),
      opinion(2, 'maybe'),
      decide(0, true),
      play(1, 'KH'),
      play(2, '9H'),
      play(3, '10D'),
    );
    expect(whyNotPlayable(viewFor(hearts, 0), c('AS'))).toBe('Hearts were led, so you must play a heart.');
    const spadesLed = run(
      gameFromDeal({ hands: DEAL_A, dealer: 2 }),
      pass(3),
      pass(0),
      bid(1, 3),
      pass(2),
      trump(1, S),
      partner(1, 'together'),
      opinion(2, 'maybe'),
      decide(0, true),
      play(1, 'QS'),
      play(2, '9S'),
      play(3, '9C'),
    );
    expect(whyNotPlayable(viewFor(spadesLed, 0), c('AH'))).toBe(
      'Spades were led, so you must play a spade. The jack of clubs counts as a spade.',
    );
    // South holds a real club and the left bower; East leads a club.
    const hands = [parseCards('JC KC AS KS AH 9D'), DEAL_A[1]!, DEAL_A[2]!, parseCards('AC JS QC 10C 9C 10D')];
    const clubsLed = run(
      gameFromDeal({ hands, dealer: 2 }),
      bid(3, 3),
      pass(0),
      pass(1),
      pass(2),
      trump(3, S),
      partner(3, 'together'),
      opinion(2, 'maybe'),
      decide(0, true),
      play(3, 'AC'),
    );
    expect(whyNotPlayable(viewFor(clubsLed, 0), c('JC'))).toBe(
      'Clubs were led, so you must play a club. The jack of clubs counts as a spade.',
    );
    expect(whyNotPlayable(viewFor(clubsLed, 0), c('AS'))).toBe('Clubs were led, so you must play a club.');
    expect(whyNotPlayable(viewFor(run(table(), play(0, 'JC')), 0), c('AS'))).toBe('It is not your turn.');
  });
  it('keeps trump and the tricks on show', () => {
    expect(trumpLine(viewFor(southBids(4, S), 0))).toBe('Trump \u2660\uFE0E');
    expect(trumpLine(viewFor(run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C')), 0))).toBe(
      'Trump \u2660\uFE0E \u00b7 tricks: Us 1, Them 0',
    );
    expect(
      trumpLine(viewFor(run(southBids(4, NO_TRUMP), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true)), 0)),
    ).toBe('No trump \u00b7 tricks: Us 0, Them 0');
    expect(trumpLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 0))).toBe('');
  });
  it('shows calls at the seats until the first lead, then the bid at the bidder (6.2)', () => {
    const called = southBids(4, S);
    expect([0, 1, 2, 3].map((s) => seatNotes(viewFor(called, 0), s as 0))).toEqual([
      ['bid 4'],
      ['passed'],
      ['passed'],
      ['dealer', 'passed'],
    ]);
    const talked = table();
    expect(seatNotes(viewFor(talked, 0), 1)).toEqual(['passed']);
    expect(seatNotes(viewFor(talked, 0), 3)).toEqual(['dealer', 'passed']);
    const led = run(talked, play(0, 'JC'));
    expect([0, 1, 2, 3].map((s) => seatNotes(viewFor(led, 0), s as 0))).toEqual([['bid 4'], [], [], ['dealer']]);
    const alone = run(southBids(7, H), opinion(1, 'no'), decide(3, true), play(0, 'AH'));
    expect([seatNotes(viewFor(alone, 0), 0), seatNotes(viewFor(alone, 0), 2)]).toEqual([
      ['bid big pepper', 'alone'],
      ['sitting out'],
    ]);
    const northSays = westBids(4, S, [0, 0], 'yes');
    expect(seatNotes(viewFor(northSays, 0), 2)).toEqual(['passed']);
  });
  it('keeps what a seat said in the talk apart from its notes, until the first lead (5.8 rule 6)', () => {
    const talked = table();
    expect([0, 1, 2, 3].map((s) => seatSpeech(viewFor(talked, 0), s as 0))).toEqual([
      null,
      'Maybe',
      null,
      "We'll play",
    ]);
    const led = run(talked, play(0, 'JC'));
    expect([0, 1, 2, 3].map((s) => seatSpeech(viewFor(led, 0), s as 0))).toEqual([null, null, null, null]);
    expect(seatSpeech(viewFor(westBids(4, S, [0, 0], 'yes'), 0), 2)).toBe('I think I can take one');
    expect(
      seatSpeech(viewFor(run(southBids(4, S), partner(0, 'together'), opinion(1, 'no'), decide(3, false)), 0), 3),
    ).toBe('You can have it');
  });
  it("shows the human's own decision at the human's seat until the first lead (5.8 rule 6)", () => {
    const decided = run(westBids(4, S, [0, 0], 'yes'), decide(0, true));
    expect(seatNotes(viewFor(decided, 0), 0)).toEqual(['passed']);
    expect(seatSpeech(viewFor(decided, 0), 0)).toBe("We'll play");
    expect(seatSpeech(viewFor(run(decided, play(1, 'KH')), 0), 0)).toBeNull();
  });
  it('says what to do now, or who is being waited for (6.3)', () => {
    expect(promptLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 3 }), 0))).toBe('Your call.');
    expect(promptLine(viewFor(gameFromDeal({ hands: DEAL_A, dealer: 0 }), 0))).toBe('Waiting for West.');
    expect(promptLine(viewFor(southBids(4, S), 0))).toBe('You won the bid. Make your declaration.');
    expect(promptLine(viewFor(westBids(4, S, [0, 0]), 0))).toBe('Play the hand, or let them have it?');
    expect(promptLine(viewFor(table(), 0))).toBe('Your turn. Lead any card.');
    const westLed = run(westBids(3, 1, [0, 0]), decide(0, true), play(1, 'KH'), play(2, '9H'), play(3, '10D'));
    expect(promptLine(viewFor(westLed, 0))).toBe('Your turn. West led hearts.');
    const won = run(table(), play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect(promptLine(viewFor(won, 0))).toBe('You won the trick.');
  });
  it('says who deals while the deal is shown (6.3 step 1)', () => {
    expect([1, 2, 3, 0].map((s) => dealsLine(s as 0))).toEqual([
      'West deals.',
      'North deals.',
      'East deals.',
      'You deal.',
    ]);
  });
});

describe('parts for the Midnight look (Midnight)', () => {
  const west = () => run(gameFromDeal({ hands: DEAL_A, dealer: 1 }), bid(2, 3), pass(3));
  const seats = [0, 1, 2, 3] as const;

  it('puts seats 0 and 2 on Us and seats 1 and 3 on Them (Midnight)', () => {
    expect(seats.map(teamOf)).toEqual(['us', 'them', 'us', 'them']);
  });
  it('gives each seat note a kind (Midnight)', () => {
    const view = viewFor(west(), 0);
    expect(seatNoteItems(view, 1)).toEqual([{ kind: 'dealer', text: 'dealer' }]);
    expect(seatNoteItems(view, 2)).toEqual([{ kind: 'bid', text: 'bid 3' }]);
    expect(seatNoteItems(view, 3)).toEqual([{ kind: 'passed', text: 'passed' }]);
    const out = viewFor(southSitsOut(), 0);
    expect(seats.flatMap((s) => seatNoteItems(out, s)).map((n) => n.kind)).toContain('sitting-out');
    expect(seats.flatMap((s) => seatNoteItems(out, s)).map((n) => n.kind)).toContain('alone');
  });
  it('keeps seatNotes equal to the texts of seatNoteItems (Midnight)', () => {
    for (const game of [firstToSpeak(), southDecides(), southToLead(), southSitsOut(), west()]) {
      const view = viewFor(game, 0);
      for (const s of seats) expect(seatNoteItems(view, s).map((n) => n.text)).toEqual(seatNotes(view, s));
    }
  });
  it('splits the bid to beat and says nothing without one (Midnight)', () => {
    const view = viewFor(west(), 0);
    expect(bidToBeat(view)).toEqual({ who: 'North', bid: '3', team: 'us', peppers: 0 });
    const beat = bidToBeat(view)!;
    expect(`${beat.who} bid ${beat.bid}.`).toBe(bidPrompt(view)[0]);
    const little = bidToBeat(viewFor(run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 6)), 0));
    expect(little).toEqual({ who: 'East', bid: 'little pepper', team: 'them', peppers: 1 });
    expect(bidToBeat(viewFor(run(gameFromDeal({ hands: DEAL_A, dealer: 2 }), bid(3, 7)), 0))?.peppers).toBe(2);
    expect(bidToBeat(viewFor(firstToSpeak(), 0))).toBeNull();
    expect(bidToBeat(viewFor(forcedDealer(), 0))).toBeNull();
  });
  it('splits a trump into name, symbol and colour (Midnight)', () => {
    for (const t of [0, 1, 2, 3, NO_TRUMP] as Trump[]) {
      const key = trumpKey(t);
      expect([key.name, key.symbol].filter(Boolean).join(' ')).toBe(trumpButton(t));
      expect(key.red).toBe(t === 1 || t === 2);
    }
    expect(trumpKey(NO_TRUMP)).toEqual({ name: 'No trump', symbol: '', red: false });
  });
  it('splits the score into two parts with a real minus sign (Midnight)', () => {
    expect(scoreParts([14, -9])).toEqual(['Us 14', 'Them −9']);
    expect(scoreParts([14, -9]).join(' · ')).toBe(scoreLine([14, -9]));
  });
  it('splits the trump line into a head and the tricks (Midnight)', () => {
    expect(trumpLineParts(viewFor(firstToSpeak(), 0))).toBeNull();
    expect(trumpLineParts(viewFor(southBids(4, S), 0))).toEqual({ head: 'Trump ♠︎', tricks: null });
    expect(trumpLineParts(viewFor(midTrick(), 0))).toEqual({ head: 'Trump ♠︎', tricks: [1, 0] });
    expect(trumpLine(viewFor(midTrick(), 0))).toBe('Trump ♠︎ · tricks: Us 1, Them 0');
  });
});
