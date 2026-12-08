import {
  NO_TRUMP,
  bidValue,
  effectiveSuit,
  gameWinner,
  isLeftBower,
  isPepper,
  isRightBower,
  rankOf,
  suitOf,
  type Bid,
  type Call,
  type Card,
  type Opinion,
  type Seat,
  type SeatView,
  type Settings,
  type Suit,
  type Trick,
  type Trump,
} from '../engine/index.ts';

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

export function trumpLine(view: SeatView): string {
  if (view.trump === null) return '';
  const head = view.trump === NO_TRUMP ? 'No trump' : `Trump ${SUIT_SYMBOLS[view.trump]}`;
  if (view.tricks.length === 0) return head;
  return `${head} ${DOT} tricks: Us ${view.tricksWon[0]}, Them ${view.tricksWon[1]}`;
}

export const scoreLine = (scores: [number, number]): string => `Us ${num(scores[0])} ${DOT} Them ${num(scores[1])}`;
export const GAME_TO = 'Game to 30';

export function seatNotes(view: SeatView, seat: Seat): string[] {
  const notes: string[] = [];
  const led = view.tricks.some((trick) => trick.cards.length > 0);
  if (view.dealer === seat) notes.push('dealer');
  const call = view.calls[seat];
  if (call !== null && call !== undefined && (!led || view.bidder === seat)) notes.push(callText(call));
  if (view.bidder === seat && (view.mode === 'card' || view.mode === 'alone')) notes.push('alone');
  if (view.sittingOut === seat) notes.push('sitting out');
  if (!led) {
    if (view.opinionBy === seat && view.opinion !== null) notes.push(opinionLine(view.opinion));
    if (view.decisionBy === seat && view.letGo !== null) notes.push(decisionLine(!view.letGo));
  }
  return notes;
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
