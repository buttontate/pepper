import type { Bid } from './bids.ts';
import type { Card, Trump } from './cards.ts';
import type { RngState } from './rng.ts';
import type { Team } from './scoring.ts';

export type Seat = 0 | 1 | 2 | 3;
export type Call = Bid | 'pass';
export type Opinion = 'yes' | 'maybe' | 'no';
/** 'alone' is big pepper: the partner sits out and no card passes. */
export type Mode = 'together' | 'card' | 'alone';
export type Phase =
  | 'bidding'
  | 'trump'
  | 'partner'
  | 'discard'
  | 'handover'
  | 'opinion'
  | 'decision'
  | 'play'
  | 'trickEnd'
  | 'handEnd'
  | 'gameOver';

export interface Settings {
  lowestBid: 1 | 3;
  noTrumpLead: 'left' | 'bidder';
}

export type Action =
  | { type: 'pass'; seat: Seat }
  | { type: 'bid'; seat: Seat; bid: Bid }
  | { type: 'trump'; seat: Seat; trump: Trump }
  | { type: 'partner'; seat: Seat; mode: 'together' | 'card' }
  | { type: 'discard'; seat: Seat; card: Card }
  | { type: 'handover'; seat: Seat; card: Card }
  | { type: 'opinion'; seat: Seat; opinion: Opinion }
  | { type: 'decide'; seat: Seat; play: boolean }
  | { type: 'play'; seat: Seat; card: Card }
  | { type: 'continue' };

/** Cards in the order played, starting with the leader. A seat that sits out is skipped. */
export interface Trick {
  leader: Seat;
  cards: Card[];
  winner: Seat | null;
}

/** One line of the score sheet. Holds nothing a player could not know. */
export interface HandResult {
  number: number;
  dealer: Seat;
  bidder: Seat;
  bid: Bid;
  forced: boolean;
  trump: Trump;
  mode: Mode;
  letGo: boolean;
  tricks: [number, number];
  /** A pepper that was set before all six tricks were played. */
  stoppedEarly: boolean;
  points: [number, number];
  scoresAfter: [number, number];
}

export interface HandState {
  number: number;
  dealer: Seat;
  /** The rules this hand started with. */
  settings: Settings;
  phase: Phase;
  /** null while waiting for 'continue' and when the game is over. */
  toAct: Seat | null;
  /** Cards held, by seat, ascending. */
  hands: Card[][];
  /** By seat. null until that seat has called. */
  calls: (Call | null)[];
  bid: Bid | null;
  bidder: Seat | null;
  /** The dealer had to bid because the first three players passed. */
  forced: boolean;
  trump: Trump | null;
  mode: Mode | null;
  discard: Card | null;
  handedOver: Card | null;
  /** The cards of a partner who is sitting out. */
  setAside: Card[];
  /** Set when the partner's cards are set aside: after the hand-over, or when trump is named on big pepper. */
  sittingOut: Seat | null;
  opinionBy: Seat | null;
  opinion: Opinion | null;
  decisionBy: Seat | null;
  /** null until decided, and for good when clubs is named. */
  letGo: boolean | null;
  /** Finished tricks, then the trick in progress. */
  tricks: Trick[];
  tricksWon: [number, number];
  result: HandResult | null;
}

export interface GameState {
  seed: string;
  rng: RngState;
  /** The seat a person plays, which decides for its team in 5.8. null when every seat is a computer. */
  human: Seat | null;
  /** Applies from the next hand dealt. */
  settings: Settings;
  scores: [number, number];
  /** Actions applied so far in this game. */
  turn: number;
  hand: HandState;
  history: HandResult[];
  winner: Team | null;
}

/** Everything one seat is allowed to know (spec 7.2). Computer players and the screen receive this, never a GameState. */
export interface SeatView {
  seat: Seat;
  human: Seat | null;
  /** The rules this hand is played under. */
  settings: Settings;
  scores: [number, number];
  winner: Team | null;
  history: HandResult[];
  handNumber: number;
  dealer: Seat;
  phase: Phase;
  toAct: Seat | null;
  /** This seat's own cards, ascending. */
  hand: Card[];
  /** How many cards each seat holds. */
  cardCounts: number[];
  /** By seat. null until that seat has called. */
  calls: (Call | null)[];
  bid: Bid | null;
  bidder: Seat | null;
  forced: boolean;
  trump: Trump | null;
  mode: Mode | null;
  sittingOut: Seat | null;
  /** The bidder's own discard. null for every other seat. */
  myDiscard: Card | null;
  /** The card passed to the bidder. Known to the bidder and to the partner who passed it; null for the other team. */
  handedOver: Card | null;
  opinionBy: Seat | null;
  opinion: Opinion | null;
  decisionBy: Seat | null;
  letGo: boolean | null;
  tricks: Trick[];
  tricksWon: [number, number];
  result: HandResult | null;
  /** This seat's legal actions now. Empty when it is not this seat's turn; 'continue' is never listed. */
  legal: Action[];
}
