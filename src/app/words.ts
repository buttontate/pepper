import {
  NO_TRUMP,
  bidValue,
  effectiveSuit,
  gameWinner,
  isLeftBower,
  isPepper,
  isRightBower,
  isTrump,
  rankOf,
  strength,
  suitOf,
  tricksPromised,
  type Bid,
  type Call,
  type Card,
  type HandResult,
  type Opinion,
  type Seat,
  type SeatView,
  type Settings,
  type Suit,
  type Trick,
  type Trump,
} from '../engine/index.ts';
import type { BidTip, Count, CountLine, DiscardTip, PartnerTip, Reason, Tip, TrumpTip } from './learn.ts';

const MINUS = '−';
const DOT = '·';

/** A whole number as it is written on screen: a minus sign, never a hyphen. */
const num = (n: number): string => (n < 0 ? `${MINUS}${-n}` : String(n));
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** Lowers the first letter of a sentence that follows a name and a colon, but keeps the word I. */
const lowered = (text: string): string => (/^I[ ']/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

export const SEAT_NAMES = ['You', 'West', 'North', 'East'];
export const seatName = (seat: Seat): string => SEAT_NAMES[seat] as string;
export const seatLabel = (seat: Seat): string => (seat === 2 ? 'North (partner)' : seatName(seat));

export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
export const SUIT_SYMBOLS = ['♠︎', '♥︎', '♦︎', '♣︎'];

const RANK_LABELS = ['9', '10', 'J', 'Q', 'K', 'A'];
const RANK_WORDS = ['9', '10', 'jack', 'queen', 'king', 'ace'];

export const rankLabel = (card: Card): string => RANK_LABELS[rankOf(card)] as string;
export const cardPhrase = (card: Card): string => `${RANK_WORDS[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;
export const cardShort = (card: Card): string => `${rankLabel(card)}${SUIT_SYMBOLS[suitOf(card)]}`;

export function bowerMark(card: Card, trump: Trump | null): 'Right' | 'Left' | null {
  if (trump === null) return null;
  if (isRightBower(card, trump)) return 'Right';
  if (isLeftBower(card, trump)) return 'Left';
  return null;
}

export function cardName(card: Card, trump: Trump | null): string {
  const mark = bowerMark(card, trump);
  const name = capital(cardPhrase(card));
  return mark === null ? name : `${name}, ${mark.toLowerCase()} bower`;
}

export const trumpName = (trump: Trump): string => (trump === NO_TRUMP ? 'no trump' : (SUIT_NAMES[trump] as string));
export const trumpButton = (trump: Trump): string =>
  trump === NO_TRUMP ? 'No trump' : `${capital(SUIT_NAMES[trump] as string)} ${SUIT_SYMBOLS[trump]}`;

export function bidName(bid: Bid): string {
  if (bid === 6) return 'little pepper';
  if (bid === 7) return 'big pepper';
  return String(bid);
}
export const callText = (call: Call): string => (call === 'pass' ? 'passed' : `bid ${bidName(call)}`);

export const PASS = 'Pass';
export const ONE_CALL_EACH = 'One call each.';

export function bidButton(bid: Bid): { label: string; note: string | null } {
  if (bid === 6) return { label: 'Little pepper', note: `all six tricks ${DOT} 7` };
  if (bid === 7) return { label: 'Big pepper', note: `all six, alone ${DOT} 14` };
  return { label: String(bid), note: null };
}

export function bidPrompt(view: SeatView): string[] {
  if (view.bid === null && view.dealer === view.seat) {
    return ['You are the dealer and the others all passed, so you must bid.', ONE_CALL_EACH];
  }
  const high = view.bid === null ? null : view.calls.findIndex((call) => call === view.bid);
  const said =
    view.bid === null || high === null ? 'No bid yet.' : `${seatName(high as Seat)} bid ${bidName(view.bid)}.`;
  return [said, 'Your call.', ONE_CALL_EACH];
}

export function pepperConfirm(bid: 6 | 7): { stakes: string; confirm: string; back: string } {
  const value = bidValue(bid);
  const who = bid === 7 ? 'you play alone and must' : 'your side must';
  const name = bid === 7 ? 'Big pepper' : 'Little pepper';
  return {
    stakes: `${name}: ${who} take all six tricks. Make it and you gain ${value} and they lose ${value}. Lose one trick and you lose ${value} and they gain ${value}.`,
    confirm: `Bid ${bidName(bid)}`,
    back: 'Back',
  };
}

/** Who leads the first trick (spec 5.9 rule 2): at no trump with the 'left' setting the seat left of the bidder, otherwise the bidder. */
export function firstLeader(bidder: Seat, trump: Trump, settings: Settings): Seat {
  return trump === NO_TRUMP && settings.noTrumpLead === 'left' ? (((bidder + 1) % 4) as Seat) : bidder;
}

/** The note under a trump button, written for the human as the bidder. */
export function trumpNote(trump: Trump, settings: Settings): string | null {
  if (trump === NO_TRUMP) {
    const leader = firstLeader(0, trump, settings);
    return `${seatName(leader)} lead${leader === 0 ? '' : 's'}`;
  }
  return trump === 3 ? 'they must play' : null;
}

export const BRING_PARTNER = 'Bring partner along';
export const TAKE_A_CARD = 'Take a card';
export const TAKE_A_CARD_NOTE =
  'Your partner hands you their highest trump, or failing that their highest card, and sits out. You discard first.';
export const BIG_PEPPER_ALONE = 'Big pepper: you play alone. No card is passed and your partner sits out.';
export const MUST_PLAY_CLUBS = 'Clubs are trump, so the hand must be played.';

export const CHOOSE_DISCARD = 'Tap the card to discard.';
export const CHOOSE_HAND_OVER = 'North is taking a card. Tap the card to hand over. You then sit out.';
export const discardButton = (card: Card): string => `Discard ${cardPhrase(card)}`;
export const handOverButton = (card: Card): string => `Hand over ${cardPhrase(card)}`;

export interface Choice {
  label: string;
  outcome: string;
}

export function decideOptions(view: SeatView): { play: Choice; letGo: Choice } {
  const bid = view.bid as Bid;
  const value = bidValue(bid);
  const team = (view.bidder ?? 1) % 2;
  const total = (view.scores[team] as number) + value;
  const after: [number, number] = team === 0 ? [total, view.scores[1]] : [view.scores[0], total];
  const ends = gameWinner(after) !== null;
  const outcome = isPepper(bid)
    ? `take one trick and you gain ${value} and they lose ${value}. Take none and you lose ${value} and they gain ${value}.`
    : `1 point a trick. Take none and lose ${value}. Set them and they lose ${value}.`;
  return {
    play: { label: 'Play the hand', outcome },
    letGo: {
      label: 'Let them have it',
      outcome: `Them +${value}, to ${num(total)}${ends ? ': they win the game.' : '. Us no change.'}`,
    },
  };
}

export const opinionLine = (opinion: Opinion): string =>
  opinion === 'yes' ? 'I think I can take one' : opinion === 'maybe' ? 'Maybe' : "I've got nothing";
export const decisionLine = (play: boolean): string => (play ? "We'll play" : 'You can have it');
export const opinionSaid = (seat: Seat, opinion: Opinion): string =>
  `${seatName(seat)}: ${lowered(opinionLine(opinion))}`;
export function decisionSaid(seat: Seat, play: boolean): string {
  if (seat === 0) return play ? 'You chose to play the hand.' : 'You let them have it.';
  return `${seatName(seat)}: ${lowered(decisionLine(play))}`;
}

/** The seats that play to a trick, from its leader round to the left, without the one sitting out. */
export function trickSeats(trick: Trick, sittingOut: Seat | null): Seat[] {
  const seats: Seat[] = [];
  for (let i = 0; i < 4; i++) {
    const seat = ((trick.leader + i) % 4) as Seat;
    if (seat !== sittingOut) seats.push(seat);
  }
  return seats;
}

const singular = (suit: Suit): string => (SUIT_NAMES[suit] as string).slice(0, -1);

export function whyNotPlayable(view: SeatView, card: Card): string {
  const trick = view.tricks[view.tricks.length - 1];
  const led = trick?.cards[0];
  if (
    view.phase !== 'play' ||
    view.toAct !== view.seat ||
    trick === undefined ||
    led === undefined ||
    view.trump === null
  ) {
    return 'It is not your turn.';
  }
  const trump = view.trump;
  const suit = effectiveSuit(led, trump);
  let text = `${capital(SUIT_NAMES[suit] as string)} were led, so you must play a ${singular(suit)}.`;
  const bower = view.hand.find((held) => isLeftBower(held, trump));
  if (bower !== undefined && (suit === trump || card === bower)) {
    text += ` The jack of ${SUIT_NAMES[suitOf(bower)]} counts as a ${singular(trump as Suit)}.`;
  }
  return text;
}

export type TeamName = 'us' | 'them';
/** Seats 0 (You) and 2 (North) are Us; seats 1 and 3 are Them. */
export const teamOf = (seat: Seat): TeamName => (seat % 2 === 0 ? 'us' : 'them');

/** The trump line in two parts: the head, and the tricks each side has won once a trick has been played. */
export function trumpLineParts(view: SeatView): { head: string; tricks: [number, number] | null } | null {
  if (view.trump === null) return null;
  const head = view.trump === NO_TRUMP ? 'No trump' : `Trump ${SUIT_SYMBOLS[view.trump]}`;
  return { head, tricks: view.tricks.length === 0 ? null : [view.tricksWon[0], view.tricksWon[1]] };
}

export function trumpLine(view: SeatView): string {
  const parts = trumpLineParts(view);
  if (parts === null) return '';
  if (parts.tricks === null) return parts.head;
  return `${parts.head} ${DOT} tricks: Us ${parts.tricks[0]}, Them ${parts.tricks[1]}`;
}

/** A trump as a key: its name, its symbol (none at no trump) and whether the symbol is red. */
export function trumpKey(trump: Trump): { name: string; symbol: string; red: boolean } {
  if (trump === NO_TRUMP) return { name: 'No trump', symbol: '', red: false };
  return {
    name: capital(SUIT_NAMES[trump] as string),
    symbol: SUIT_SYMBOLS[trump] as string,
    red: trump === 1 || trump === 2,
  };
}

export const scoreParts = (scores: [number, number]): [string, string] => [
  `Us ${num(scores[0])}`,
  `Them ${num(scores[1])}`,
];
export const scoreLine = (scores: [number, number]): string => scoreParts(scores).join(` ${DOT} `);
export const GAME_TO = 'Game to 30';

export type NoteKind = 'dealer' | 'passed' | 'bid' | 'alone' | 'sitting-out';

export function seatNoteItems(view: SeatView, seat: Seat): { kind: NoteKind; text: string }[] {
  const notes: { kind: NoteKind; text: string }[] = [];
  const led = view.tricks.some((trick) => trick.cards.length > 0);
  if (view.dealer === seat) notes.push({ kind: 'dealer', text: 'dealer' });
  const call = view.calls[seat];
  if (call !== null && call !== undefined && (!led || view.bidder === seat)) {
    notes.push({ kind: call === 'pass' ? 'passed' : 'bid', text: callText(call) });
  }
  if (view.bidder === seat && (view.mode === 'card' || view.mode === 'alone'))
    notes.push({ kind: 'alone', text: 'alone' });
  if (view.sittingOut === seat) notes.push({ kind: 'sitting-out', text: 'sitting out' });
  return notes;
}

export const seatNotes = (view: SeatView, seat: Seat): string[] => seatNoteItems(view, seat).map((n) => n.text);

/** The bid that stands, split for the headline; null when none stands or the dealer is forced to bid. */
export function bidToBeat(view: SeatView): { who: string; bid: string; team: TeamName; peppers: 0 | 1 | 2 } | null {
  if (view.bid === null) return null;
  const high = view.calls.findIndex((call) => call === view.bid);
  if (high < 0) return null;
  const seat = high as Seat;
  return {
    who: seatName(seat),
    bid: bidName(view.bid),
    team: teamOf(seat),
    peppers: view.bid === 6 ? 1 : view.bid === 7 ? 2 : 0,
  };
}

/**
 * What a seat said aloud in the talk (5.8 rule 6), shown at that seat until the first lead. Kept apart from the
 * seat's notes so that it can read as that player speaking (the owner, 2026-12-08). One seat gives the opinion and
 * its partner the decision, so a seat says one thing at most.
 */
export function seatSpeech(view: SeatView, seat: Seat): string | null {
  if (view.tricks.some((trick) => trick.cards.length > 0)) return null;
  if (view.opinionBy === seat && view.opinion !== null) return opinionLine(view.opinion);
  if (view.decisionBy === seat && view.letGo !== null) return decisionLine(!view.letGo);
  return null;
}

export function promptLine(view: SeatView): string {
  if (view.phase === 'gameOver') return 'The game is over.';
  if (view.phase === 'handEnd') return 'The hand is over.';
  if (view.phase === 'trickEnd') {
    const winner = view.tricks[view.tricks.length - 1]?.winner;
    return winner === null || winner === undefined ? 'The trick is over.' : `${seatName(winner)} won the trick.`;
  }
  if (view.toAct !== view.seat) {
    const waiting = view.toAct === null ? '' : `Waiting for ${seatName(view.toAct)}.`;
    return view.sittingOut === view.seat ? `You are sitting out this hand. ${waiting}`.trim() : waiting;
  }
  switch (view.phase) {
    case 'bidding':
      return 'Your call.';
    case 'trump':
    case 'partner':
      return 'You won the bid. Make your declaration.';
    case 'discard':
      return CHOOSE_DISCARD;
    case 'handover':
      return `Choose a card to hand to ${seatName((view.bidder ?? 0) as Seat)}.`;
    case 'decision':
      return 'Play the hand, or let them have it?';
    case 'play': {
      const trick = view.tricks[view.tricks.length - 1];
      const led = trick?.cards[0];
      if (trick === undefined || led === undefined || view.trump === null) return 'Your turn. Lead any card.';
      return `Your turn. ${seatName(trick.leader)} led ${SUIT_NAMES[effectiveSuit(led, view.trump)]}.`;
    }
    default:
      return 'Your turn.';
  }
}

// ---------------------------------------------------------------------------
// The hand result, the score sheet, where things stand and what has happened
// ---------------------------------------------------------------------------

type Team = 0 | 1;

const signed = (n: number): string => (n > 0 ? `+${n}` : num(n));
const SIDES = ['You and North', 'West and East'];
const sideName = (team: Team): string => SIDES[team] as string;
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const tricksText = (n: number): string => `${n} ${n === 1 ? 'trick' : 'tricks'}`;
const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;
/** A seat's name followed by the form of the verb that goes with it: You take, West takes. */
const doing = (seat: Seat, you: string, other: string): string => `${seatName(seat)} ${seat === 0 ? you : other}`;
const trumpPhrase = (trump: Trump): string => (trump === NO_TRUMP ? 'at no trump' : `in ${trumpName(trump)}`);

export interface ResultWords {
  bidding: string;
  other: string;
  tie: string | null;
  totals: string;
  next: 'Next hand' | 'See result';
}

/** The hand result of spec 6.4. `lastWinner` is the winner of the last trick played, or null when the hand was let go. */
export function resultWords(r: HandResult, lastWinner: Seat | null): ResultWords {
  const team = (r.bidder % 2) as Team;
  const otherTeam = (1 - team) as Team;
  const bidderName = seatName(r.bidder);
  const bidded = `${bidderName} bid ${bidName(r.bid)}`;
  const mine = r.tricks[team];
  const theirs = r.tricks[otherTeam];
  const promised = tricksPromised(r.bid);
  const otherSide = sideName(otherTeam);
  let bidding: string;
  let other: string;
  if (r.letGo) {
    bidding = `${bidded}: ${signed(r.points[team])}`;
    other = `${otherSide} let ${r.bidder === 0 ? 'you' : bidderName} have it: no change`;
  } else if (isPepper(r.bid) && mine < promised) {
    const ordinal = ORDINALS[r.tricks[0] + r.tricks[1] - 1] as string;
    const winner = seatName(lastWinner ?? r.bidder);
    bidding = `${bidded}, set: ${signed(r.points[team])}`;
    other = `${winner} won the ${ordinal} trick, so the pepper is set${r.stoppedEarly ? ' and the hand stops there' : ''}: ${signed(r.points[otherTeam])}`;
  } else {
    bidding = `${bidded} and took ${mine}${mine < promised ? ', set' : ''}: ${signed(r.points[team])}`;
    other = `${otherSide} ${theirs === 0 ? 'played and took no tricks' : `took ${tricksText(theirs)}`}: ${signed(r.points[otherTeam])}`;
  }
  const over = gameWinner(r.scoresAfter) !== null;
  const [us, them] = r.scoresAfter;
  return {
    bidding,
    other,
    tie: !over && us === them && us >= 30 ? `Tied at ${us}: one more hand` : null,
    totals: scoreLine(r.scoresAfter),
    next: over ? 'See result' : 'Next hand',
  };
}

export function gameOverLine(scores: [number, number], winner: 0 | 1): string {
  return `${sideName(winner)} win the game, ${num(scores[winner] as number)} to ${num(scores[winner === 0 ? 1 : 0])}.`;
}

export function scoreSheetRow(r: HandResult): { hand: string; bid: string; result: string; us: string; them: string } {
  const team = r.bidder % 2;
  const change = (n: number): string => (n === 0 ? 'no change' : signed(n));
  return {
    hand: String(r.number),
    bid: `${seatName(r.bidder)} bid ${bidName(r.bid)} ${trumpPhrase(r.trump)}${r.mode === 'together' ? '' : ', alone'}`,
    result: r.letGo ? 'let go' : (r.points[team] as number) > 0 ? 'made' : 'set',
    us: `${num(r.scoresAfter[0])} (${change(r.points[0])})`,
    them: `${num(r.scoresAfter[1])} (${change(r.points[1])})`,
  };
}

const scoreSentence = (scores: [number, number]): string => `Us ${num(scores[0])}, Them ${num(scores[1])}`;

/** The seat that holds the bid so far: the bidder, or while bidding the one whose call is the highest. */
function bidderOf(view: SeatView): Seat | null {
  if (view.bidder !== null) return view.bidder;
  if (view.bid === null) return null;
  const index = view.calls.findIndex((call) => call === view.bid);
  return index < 0 ? null : (index as Seat);
}

export function whereThingsStand(view: SeatView): string {
  const holder = bidderOf(view);
  let middle = 'No bid yet.';
  if (view.bid !== null && holder !== null) {
    const trump = view.trump === null ? '' : ` ${trumpPhrase(view.trump)}`;
    const alone = view.mode === 'card' || view.mode === 'alone' ? ', alone' : '';
    middle = `${seatName(holder)} bid ${bidName(view.bid)}${trump}${alone}.`;
  }
  let last: string;
  if (view.phase === 'gameOver') last = 'The game is over.';
  else if (view.phase === 'handEnd') last = 'The hand is over.';
  else if (view.phase === 'trickEnd') {
    const winner = view.tricks[view.tricks.length - 1]?.winner;
    last = winner === null || winner === undefined ? 'The trick is over.' : `${seatName(winner)} won the trick.`;
  } else last = view.toAct === null || view.toAct === 0 ? 'Your turn.' : `${seatName(view.toAct)}'s turn.`;
  return `${scoreSentence(view.scores)}. ${middle} ${last}`;
}
export const TAP_TO_CARRY_ON = 'Tap to carry on.';

/** The calls, trump, mode, cards changing hands, the talk and the decision, each only when it has happened. */
function setupLines(view: SeatView): string[] {
  const lines: string[] = [];
  for (let i = 1; i <= 4; i++) {
    const seat = ((view.dealer + i) % 4) as Seat;
    const call = view.calls[seat];
    if (call === null || call === undefined) continue;
    const forced = view.forced && seat === view.dealer && call !== 'pass';
    lines.push(`${seatName(seat)} ${callText(call)}${forced ? ', as the dealer must' : ''}.`);
  }
  const bidder = view.bidder;
  if (bidder !== null && view.trump !== null) {
    const partner = partnerOf(bidder);
    lines.push(`${seatName(bidder)} named ${trumpName(view.trump)}.`);
    if (view.trump === NO_TRUMP) {
      const leader = firstLeader(bidder, view.trump, view.settings);
      lines.push(`${doing(leader, 'lead', 'leads')}.`);
    } else if (view.trump === 3) lines.push(MUST_PLAY_CLUBS);
    if (view.mode === 'together') lines.push(`${doing(bidder, 'bring', 'brings')} ${seatName(partner)} along.`);
    else if (view.mode === 'card') {
      lines.push(`${doing(bidder, 'take a card', 'takes a card')}. ${doing(partner, 'sit out', 'sits out')}.`);
    } else if (view.mode === 'alone') {
      lines.push(`${doing(bidder, 'play alone', 'plays alone')}. ${doing(partner, 'sit out', 'sits out')}.`);
    }
    if (view.myDiscard !== null) lines.push(`You discarded the ${cardPhrase(view.myDiscard)}.`);
    if (view.handedOver !== null) {
      lines.push(
        bidder === 0
          ? `${seatName(partner)} handed you the ${cardPhrase(view.handedOver)}.`
          : `You handed ${seatName(bidder)} the ${cardPhrase(view.handedOver)}.`,
      );
    }
  }
  if (view.opinionBy !== null && view.opinion !== null) lines.push(opinionSaid(view.opinionBy, view.opinion));
  if (view.decisionBy !== null && view.letGo !== null) lines.push(decisionSaid(view.decisionBy, !view.letGo));
  return lines;
}

export function thisHandLines(view: SeatView): string[] {
  const lines = setupLines(view);
  view.tricks.forEach((trick, index) => {
    if (trick.winner === null) return;
    const seats = trickSeats(trick, view.sittingOut);
    const played = trick.cards.map((card, i) => {
      const seat = seats[i] as Seat;
      return `${seatName(seat)}${i === 0 ? ' led' : ''} ${cardShort(card)}`;
    });
    lines.push(`Trick ${index + 1}: ${played.join(', ')}. ${seatName(trick.winner)} won.`);
  });
  return lines;
}

/** Everything that has happened in the hand, in the order it happened, one line for each event. */
function handEvents(view: SeatView): string[] {
  const lines = setupLines(view);
  for (const trick of view.tricks) {
    const seats = trickSeats(trick, view.sittingOut);
    trick.cards.forEach((card, i) => {
      lines.push(`${seatName(seats[i] as Seat)} ${i === 0 ? 'led' : 'played'} the ${cardPhrase(card)}.`);
    });
    if (trick.winner !== null) lines.push(`${seatName(trick.winner)} won the trick.`);
  }
  const r = view.result;
  if (r !== null) {
    const decided = view.tricks.filter((trick) => trick.winner !== null);
    const lastWinner = r.letGo ? null : (decided[decided.length - 1]?.winner ?? null);
    const words = resultWords(r, lastWinner);
    lines.push(`${words.bidding}.`, `${words.other}.`);
    if (words.tie !== null) lines.push(`${words.tie}.`);
    const winner = gameWinner(r.scoresAfter);
    if (winner !== null) lines.push(gameOverLine(r.scoresAfter, winner));
  }
  return lines;
}

/** What changed between two views, for the status line and the announcer. */
export function happened(before: SeatView | null, view: SeatView): string[] {
  const fresh = before === null || before.handNumber !== view.handNumber;
  const known = fresh ? 0 : handEvents(before).length;
  const news = handEvents(view).slice(known);
  return fresh ? [`Hand ${view.handNumber}. ${seatName(view.dealer)} dealt.`, ...news] : news;
}

export const SETTING_LABELS = {
  lowestBid: 'Lowest bid',
  noTrumpLead: 'Who leads at no trump',
  left: "The player to the bidder's left",
  bidder: 'The bidder',
  speed: 'Game speed',
  speeds: { relaxed: 'Relaxed', normal: 'Normal', fast: 'Fast' },
  learn: 'Learn mode',
  learns: { off: 'Off', on: 'On' },
  nextHand: 'applies from the next hand',
};

/** The headings of How to play that follow the rules of rules.ts. */
export const HOW_TO_HEADS = { scoring: 'Scoring', settings: 'Your settings', keeping: 'Keeping your game' };
/** The column heads of the score sheet. */
export const SCORE_SHEET_HEAD = ['Hand', 'Bid', 'Result', 'Us', 'Them'] as const;

export const FALLBACK_LINE = 'The computer players are using their simpler method on this device.';
export const CANNOT_SAVE_LINE = 'Games cannot be saved on this device.';
export const versionLine = (version: string): string => `Version ${version}`;

export const HAND_OVER_RULE =
  'When you take a card, your partner hands you their highest trump, or failing that their highest card (an ace first), and sits out.';
export const SAFARI_LIMITS = [
  'In Safari on iPhone, iPad or Mac, a game played in a browser tab can be deleted by Safari after about a week without a visit. Adding the app to the home screen, or to the Dock on a Mac, is what keeps a game.',
  'A game begun in Safari does not appear in the home-screen app. They are separate.',
];

export const settingsLine = (settings: Settings): string =>
  `${SETTING_LABELS.lowestBid}: ${settings.lowestBid}. ${SETTING_LABELS.noTrumpLead}: ${lowered(settings.noTrumpLead === 'left' ? SETTING_LABELS.left : SETTING_LABELS.bidder)}.`;

export function differentRulesLine(hand: Settings, current: Settings): string | null {
  if (hand.lowestBid === current.lowestBid && hand.noTrumpLead === current.noTrumpLead) return null;
  return `The hand in progress started under different rules. ${settingsLine(hand)} Your changes apply from the next hand.`;
}

export const abandonLine = (scores: [number, number]): string =>
  `Start a new game? The game in progress will be abandoned at ${scoreSentence(scores)}.`;
export const chosenTrump = (trump: Trump): string => `You named ${trumpName(trump)}.`;

export const LABELS = {
  title: 'Pepper',
  newGame: 'New game',
  continueGame: 'Continue game',
  howToPlay: 'How to play',
  settings: 'Settings',
  thisHand: 'This hand',
  scoreSheet: 'Score sheet',
  home: 'Home',
  menu: 'Menu',
  close: 'Close',
  back: 'Back',
  carryOn: 'Carry on',
  skipToResult: 'Skip to result',
  startNewGame: 'Start a new game',
  keepPlaying: 'Keep playing',
  playAlone: 'Play alone',
  nameTrump: 'Name trump.',
  noHandsYet: 'No hands have been scored yet.',
  nothingYet: 'Nothing has happened yet in this hand.',
  sittingOut: 'You are sitting out this hand.',
};

// ---------------------------------------------------------------------------
// The table
// ---------------------------------------------------------------------------

/** Said after the score on the strip, so that its spoken name says what it opens. */
export const SCORE_STRIP_OPENS = `. ${LABELS.scoreSheet}`;
/** What a row of card backs says: the number of cards a computer player holds. */
export const cardsHeld = (count: number): string => `${count} ${count === 1 ? 'card' : 'cards'}`;
export const LED_WORD = 'led';
export const WINS_WORD = 'wins';
/** The spoken name of a card in the trick: whose it is, what it is, and whether it led or is winning. */
export function trickCardName(seat: Seat, card: Card, trump: Trump | null, led: boolean, wins: boolean): string {
  return `${seatName(seat)}: ${cardName(card, trump)}${led ? `, ${LED_WORD}` : ''}${wins ? `, ${WINS_WORD}` : ''}`;
}
/** The small mark on the card North handed over, and the words added to its spoken name. */
export const FROM_NORTH_MARK = 'N';
export const fromNorthName = (name: string): string => `${name}, from North`;
/** The prompt line while a new hand's deal is shown (6.3 step 1). */
export const dealsLine = (dealer: Seat): string => `${doing(dealer, 'deal', 'deals')}.`;

// ---------------------------------------------------------------------------
// Learn mode
// ---------------------------------------------------------------------------

export const LEARN = { label: 'Learn', why: 'Why?', discardMark: 'Out' };

/** A count kept in halves, as it is written: 7 is "3½", 1 is "½", -1 is "−½". */
export function halvesText(halves: number): string {
  const sign = halves < 0 ? MINUS : '';
  const abs = Math.abs(halves);
  const whole = Math.floor(abs / 2);
  const half = abs % 2 === 1 ? '½' : '';
  return `${sign}${whole === 0 && half !== '' ? '' : whole}${half}`;
}

/** The mark a card carries on the count: "½" or "1". */
export const markText = (halves: 1 | 2): string => (halves === 1 ? '½' : '1');

/** A trump as the tips name it: its symbol, or "no trump". */
const learnTrump = (trump: Trump): string => (trump === NO_TRUMP ? 'no trump' : (SUIT_SYMBOLS[trump] as string));
const learnOpening = (trump: Trump): string => (trump === NO_TRUMP ? 'At no trump' : `With ${learnTrump(trump)} trump`);

/** The lines' sum, with the trumps short of three taken off: "4 − ½ short of trumps". */
function countParts(count: Count): string {
  const cards = halvesText(count.lines.reduce((sum, line) => sum + line.halves, 0));
  return count.short > 0 ? `${cards} ${MINUS} ${halvesText(count.short)} short of trumps` : cards;
}

/** Trumps as a list: "♥︎", "♥︎ and ♣︎", "♥︎, ♦︎ and no trump". */
function trumpList(trumps: Trump[]): string {
  const names = trumps.map(learnTrump);
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The other trumps that count as much as the tip's best, in the order spades, hearts, diamonds, clubs, no trump. */
const tiedWith = (tip: BidTip | TrumpTip): Trump[] =>
  tip.all.filter((count) => count.trump !== tip.best.trump && count.alone === tip.best.alone).map((c) => c.trump);

/** The one line the Learn panel shows for a tip. */
export function learnLine(tip: Tip): string {
  switch (tip.step) {
    case 'bid': {
      const opening = learnOpening(tip.best.trump);
      if (tip.why === 'big') return `${opening}, your cards alone count ${halvesText(tip.best.alone)}. Big pepper.`;
      let ending: string;
      if (tip.why === 'bid') ending = `Bid ${tip.want}.`;
      else if (tip.why === 'little') ending = 'Little pepper.';
      else if (tip.why === 'belowLowest') ending = `Below ${tip.lowest}: pass.`;
      else if (tip.why === 'forced') ending = `You must bid: ${tip.lowest}, the lowest.`;
      else {
        const by = tip.toBeat === null ? '' : ` ${seatName(tip.toBeat.by)}'s ${bidName(tip.toBeat.bid)}`;
        ending = `${capital(bidName(tip.want as Bid))} does not beat${by}: pass.`;
      }
      return `${opening}: ${countParts(tip.best)} + 1 for partner = ${halvesText(tip.total)}. ${ending}`;
    }
    case 'trump': {
      const { best } = tip;
      const count = best.short > 0 ? `${countParts(best)} = ${halvesText(best.alone)}` : countParts(best);
      const ties = tiedWith(tip);
      const tie =
        ties.length === 0
          ? ''
          : ` ${capital(trumpList(ties))} ${ties.length === 1 ? 'ties' : 'tie'}; ${learnTrump(tip.trump)} comes first.`;
      return `${capital(learnTrump(tip.trump))} counts the most: ${count}.${tie}`;
    }
    case 'partner': {
      const on = tip.bid === 6 ? 'On little pepper' : `On a bid of ${tip.bid}`;
      return tip.mode === 'together'
        ? `${on}, bring partner along: their six cards are the +1 in your count.`
        : `${on}, take a card: you need almost every trick.`;
    }
    case 'discard':
      return tip.why === 'shortSuit'
        ? `Discard ${cardShort(tip.card)}: the lowest card that isn't a trump or an ace, from the shortest suit that has one.`
        : `Discard ${cardShort(tip.card)}: every card is a trump or an ace, so the lowest trump.`;
  }
}

// The "Why?" sheets of Learn mode (spec 5.6).

/** Titles, headings and the fixed paragraphs of the three sheets. */
export const WHY = {
  countTitle: 'How your hand counts',
  partnerTitle: 'Partner or a card?',
  discardTitle: 'Which card to discard',
  eachCard: (trump: Trump): string =>
    trump === NO_TRUMP ? 'Each card, at no trump' : `Each card, with ${learnTrump(trump)} as trump`,
  whyTrump: 'Why this trump',
  fromCount: 'From count to bid',
  nameTrump: 'Naming the trump',
  noCount: 'Too low to take a trick',
  leadOnly: 'Counts only when the bidder leads at no trump',
  shortRow: 'Short of three trumps',
  partnerRow: 'Partner along',
  partnerValue: '+1',
  yourCount: 'Your count',
  ruleOfThumb:
    'A rule of thumb. The computer players think each hand through more carefully, so now and then they bid differently.',
  ruleNote: 'A rule of thumb: the one the computer players start from.',
  together: 'Bring partner along: a bid of 1 to 4',
  togetherText:
    "Your partner's six cards play too. Your count already gave them 1: about one trick. You need only some of the six tricks, and two hands share them.",
  card: 'Take a card: a bid of 5, or little pepper',
  cardText:
    'You need almost every trick. You discard your weakest card, your partner hands you their best one (their highest trump, or with no trump their highest card), and your hand plays alone against the other two, as strong as it can be.',
  testGames:
    "In the computer players' test games, a bid of 5 was made 76 times in 100 with a card, and 69 with partner along.",
  bigPepper: 'Big pepper',
  bigPepperText: 'You always play alone, and no card is passed.',
  discardRule:
    "The rule: the lowest card that isn't a trump or an ace, from the shortest suit that has one. If every card is a trump or an ace, the lowest trump.",
  passedOver: 'It passes over your trumps and your aces.',
  thenPartner: 'Then your partner hands you their highest trump, or with no trump their highest card.',
};

const bidCall = (call: Bid): string => (call === 6 || call === 7 ? bidName(call) : `bid ${call}`);

/** A count's cards as the sheet reads them: the trumps from the right bower down, then the other suits, high to low. */
export function countOrder(lines: CountLine[], trump: Trump): CountLine[] {
  const key = (card: Card): number =>
    isTrump(card, trump) ? 1000 - strength(card, trump) : 100 * (1 + suitOf(card)) + (5 - rankOf(card)) + 1000;
  return [...lines].sort((a, b) => key(a.card) - key(b.card));
}

/** The sum of a bid or trump tip in one line: "J♥︎ 1 · A♥︎ 1 · partner 1 = 3 → bid 3". */
export function countSum(tip: BidTip | TrumpTip): string {
  const { best } = tip;
  const parts = countOrder(best.lines, best.trump)
    .filter((l) => l.halves > 0)
    .map((l) => `${cardShort(l.card)} ${halvesText(l.halves)}`);
  if (best.short > 0) parts.push(`short ${halvesText(-best.short)}`);
  parts.push('partner 1');
  const total = halvesText(best.alone + 2);
  const sum = `${parts.join(` ${DOT} `)} = ${total}`;
  if (tip.step === 'trump') return `${sum} with partner`;
  return `${sum} → ${tip.call === 'pass' ? 'pass' : bidCall(tip.call)}`;
}

/** Why one card counts what it counts, in a sentence. `hand` and `trump` give the length of an ace's suit. */
export function reasonText(line: CountLine, hand: Card[], trump: Trump): string {
  const reason: Reason = line.reason;
  switch (reason) {
    case 'right':
      return 'Right bower, the top trump';
    case 'run':
      return 'Next in a run of trumps from the right bower';
    case 'left3':
      return 'Left bower, with three or more trumps';
    case 'ace3':
      return 'Ace of trump, with three or more trumps';
    case 'trump':
      return 'Another trump';
    case 'aceShort': {
      const suit = suitOf(line.card);
      const length = hand.filter((card) => effectiveSuit(card, trump) === suit).length;
      const name = singular(suit);
      return length <= 1 ? `An ace, your only ${name}` : `An ace, with one other ${name}`;
    }
    case 'aceLong':
      return 'An ace, in a suit of three or more';
    case 'kingWithAce':
    case 'ntKingWithAce':
      return 'A king, with its ace';
    case 'ntAce':
      return 'An ace';
    case 'ntKing':
      return 'A king, with another card of its suit';
    case 'ntQueen':
      return 'A queen, with its ace and king';
    case 'ntLeadOnly':
      return WHY.leadOnly;
    case 'none':
      return WHY.noCount;
  }
}

/** The five totals with partner, in the order of the tip: spades, hearts, diamonds, clubs, no trump. */
export function totalsText(tip: BidTip | TrumpTip): string {
  return tip.all.map((count) => `${learnTrump(count.trump)} ${halvesText(count.alone + 2)}`).join(` ${DOT} `);
}

/** The sentence above the totals: which trump counts the most. */
export const whyTrumpText = (trump: Trump): string =>
  `Every trump is counted the same way, and ${trump === NO_TRUMP ? 'no trump' : learnTrump(trump)} counts the most. With partner:`;

/** Below the totals when others count as much as the best: the tie, and the order that settles it. Null with no tie. */
export function trumpTieText(tip: BidTip | TrumpTip): string | null {
  const ties = tiedWith(tip);
  if (ties.length === 0) return null;
  const order = ([0, 1, 2, 3, NO_TRUMP] as Trump[]).map(learnTrump).join(', ');
  return `${capital(trumpList([tip.best.trump, ...ties]))} count the same; a tie goes to the first of ${order}.`;
}

/** From count to bid: one sentence for each way a bid tip can end. */
export function fromCountText(tip: BidTip): string {
  const total = halvesText(tip.total);
  // The bid to beat, when there is one and the count beats it: ", which beats West's 3".
  const beats = tip.toBeat === null ? '' : `, which beats ${seatName(tip.toBeat.by)}'s ${bidName(tip.toBeat.bid)}`;
  switch (tip.why) {
    case 'bid':
      return `${total} ${tip.total % 2 === 1 ? `rounds down to a bid of ${tip.want}` : `is a bid of ${tip.want}`}${beats}. A count of 6 with partner is little pepper, and 6 alone is big pepper.`;
    case 'little':
      return `${total} with partner is little pepper${beats}: you ask for all six tricks. Alone, a count of 6 would be big pepper.`;
    case 'big':
      return `Your cards alone count ${halvesText(tip.best.alone)}: every trick. That is big pepper${beats}.`;
    case 'belowLowest':
      return `${total} is below the lowest bid of ${tip.lowest}, so pass.`;
    case 'forced':
      return `You are the dealer and everyone passed, so you must bid. The lowest bid is ${tip.lowest}.`;
    case 'doesNotBeat': {
      const by = tip.toBeat === null ? '' : ` ${seatName(tip.toBeat.by)}'s ${bidName(tip.toBeat.bid)}`;
      return `${total} is a bid of ${bidName(tip.want as Bid)}, which does not beat${by}. So pass.`;
    }
  }
}

/** The trump step's sentence, in place of From count to bid. */
export const trumpSentence = (tip: TrumpTip): string =>
  `Name the trump with the biggest count. Here that is ${tip.trump === NO_TRUMP ? 'no trump' : learnTrump(tip.trump)}: ${halvesText(tip.best.alone + 2)} with partner.`;

/** The partner sheet's opening line: "You bid 4 → bring partner along". */
export const partnerHead = (tip: PartnerTip): string =>
  `You bid ${bidName(tip.bid)} → ${tip.mode === 'together' ? 'bring partner along' : 'take a card'}`;

/** The discard sheet's lines: the card, the rule's reach, and the suit. */
export function discardWhy(tip: DiscardTip): string[] {
  const card = cardShort(tip.card);
  if (tip.why === 'lowestTrump')
    return [`Discard ${card}. Every card you hold is a trump or an ace, so the lowest trump goes.`];
  const suit = SUIT_NAMES[effectiveSuit(tip.card, tip.trump)];
  return [
    `Discard ${card}. ${WHY.passedOver}`,
    `Your ${suit} are your shortest suit with a card to spare: ${tip.suitLength} ${tip.suitLength === 1 ? 'card' : 'cards'}.`,
  ];
}
