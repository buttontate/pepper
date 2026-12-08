import { BIG_PEPPER, isPepper, type Bid } from './bids.ts';
import { effectiveSuit, NO_TRUMP, type Card, type Trump } from './cards.ts';
import { dealHands, nextBelow, rngFromSeed, type RngState } from './rng.ts';
import { gameWinner, scoreHand } from './scoring.ts';
import { legalCards, trickWinnerIndex } from './tricks.ts';
import type { Action, GameState, HandResult, HandState, Opinion, Seat, Settings, Trick } from './types.ts';

export const DEFAULT_SETTINGS: Settings = { lowestBid: 3, noTrumpLead: 'left' };

export class IllegalActionError extends Error {
  override name = 'IllegalActionError';
}

const CLUBS = 3;

const left = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;
const partnerOf = (seat: Seat): Seat => ((seat + 2) % 4) as Seat;

/** The next seat to the left that is taking part. */
function nextActive(h: HandState, seat: Seat): Seat {
  let s = left(seat);
  while (s === h.sittingOut) s = left(s);
  return s;
}

export function freshHand(number: number, dealer: Seat, settings: Settings, hands: Card[][]): HandState {
  return {
    number,
    dealer,
    settings: { ...settings },
    phase: 'bidding',
    toAct: left(dealer),
    hands,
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
  };
}

export function newGame(opts: { seed: string; settings: Settings; human: Seat | null }): GameState {
  const rng = rngFromSeed(opts.seed);
  const dealer = nextBelow(rng, 4) as Seat;
  const hands = dealHands(rng);
  return {
    seed: opts.seed,
    rng,
    human: opts.human,
    settings: { ...opts.settings },
    scores: [0, 0],
    turn: 0,
    hand: freshHand(1, dealer, opts.settings, hands),
    history: [],
    winner: null,
  };
}

/**
 * The actions the seat to act may take, in a fixed order:
 * bidding: pass first (when allowed), then bids ascending; trump: 0 to 4 (spades, hearts, diamonds, clubs, no trump);
 * partner: together, then card; discard, handover and play: cards ascending; opinion: yes, maybe, no;
 * decision: play, then let go; trickEnd and handEnd: continue alone; gameOver: none.
 * Key order of each action object: pass `{ type, seat }`; bid `{ type, seat, bid }`; trump `{ type, seat, trump }`;
 * partner `{ type, seat, mode }`; discard, handover and play `{ type, seat, card }`; opinion `{ type, seat, opinion }`;
 * decide `{ type, seat, play }`; continue `{ type }`. Callers who compare actions as JSON depend on that key order.
 */
export function legalActions(state: GameState): Action[] {
  const h = state.hand;
  const seat = h.toAct;
  switch (h.phase) {
    case 'bidding': {
      if (seat === null) return [];
      const out: Action[] = [];
      const forcedDealer = seat === h.dealer && h.bid === null;
      if (!forcedDealer) out.push({ type: 'pass', seat });
      const from = Math.max(h.settings.lowestBid, (h.bid ?? 0) + 1);
      for (let b = from; b <= BIG_PEPPER; b++) out.push({ type: 'bid', seat, bid: b as Bid });
      return out;
    }
    case 'trump':
      if (seat === null) return [];
      return ([0, 1, 2, 3, 4] as Trump[]).map((trump) => ({ type: 'trump', seat, trump }));
    case 'partner':
      if (seat === null) return [];
      return [
        { type: 'partner', seat, mode: 'together' },
        { type: 'partner', seat, mode: 'card' },
      ];
    case 'discard':
      if (seat === null) return [];
      return [...(h.hands[seat] as Card[])].sort((a, b) => a - b).map((card) => ({ type: 'discard', seat, card }));
    case 'handover':
      if (seat === null) return [];
      return [...(h.hands[seat] as Card[])].sort((a, b) => a - b).map((card) => ({ type: 'handover', seat, card }));
    case 'opinion':
      if (seat === null) return [];
      return (['yes', 'maybe', 'no'] as Opinion[]).map((opinion) => ({ type: 'opinion', seat, opinion }));
    case 'decision':
      if (seat === null) return [];
      return [
        { type: 'decide', seat, play: true },
        { type: 'decide', seat, play: false },
      ];
    case 'play': {
      if (seat === null) return [];
      const trick = h.tricks[h.tricks.length - 1];
      const trump = h.trump as Trump;
      const led = trick && trick.cards.length > 0 ? effectiveSuit(trick.cards[0] as Card, trump) : null;
      return legalCards(h.hands[seat] as Card[], led, trump).map((card) => ({ type: 'play', seat, card }));
    }
    case 'trickEnd':
    case 'handEnd':
      return [{ type: 'continue' }];
    default:
      return [];
  }
}

/** Scores the hand, adds it to the history and the scores, and moves to handEnd. Used for a finished hand, whether played or let go. */
function finishHand(state: GameState, h: HandState, letGo: boolean): GameState {
  const bidder = h.bidder as Seat;
  const bid = h.bid as Bid;
  const side = bidder % 2;
  const bidderTricks = h.tricksWon[side] as number;
  const otherTricks = h.tricksWon[1 - side] as number;
  const { bidding, other } = scoreHand({ bid, letGo, bidderTricks, otherTricks });
  const points: [number, number] = side === 0 ? [bidding, other] : [other, bidding];
  const scoresAfter: [number, number] = [state.scores[0] + points[0], state.scores[1] + points[1]];
  const result: HandResult = {
    number: h.number,
    dealer: h.dealer,
    bidder,
    bid,
    forced: h.forced,
    trump: h.trump as Trump,
    mode: h.mode ?? 'together',
    letGo,
    tricks: [h.tricksWon[0], h.tricksWon[1]],
    stoppedEarly: !letGo && isPepper(bid) && bidderTricks + otherTricks < 6,
    points,
    scoresAfter,
  };
  h.result = result;
  h.phase = 'handEnd';
  h.toAct = null;
  return { ...state, scores: scoresAfter, history: [...state.history, result], winner: gameWinner(scoresAfter) };
}

/** Starts the first trick. At no trump the leader follows the hand's own setting; otherwise the bidder leads (5.9 rule 2). */
function startPlay(h: HandState): void {
  const bidder = h.bidder as Seat;
  const leader = h.trump === NO_TRUMP && h.settings.noTrumpLead === 'left' ? nextActive(h, bidder) : bidder;
  h.phase = 'play';
  h.tricks = [{ leader, cards: [], winner: null }];
  h.toAct = leader;
}

/** Where every declaration ends. Clubs is played at once, with the bidder to lead; any other suit goes to the other team (5.8 rules 3 and 6). */
function afterDeclaration(state: GameState, h: HandState): void {
  const bidder = h.bidder as Seat;
  if (h.trump === CLUBS) {
    startPlay(h);
    return;
  }
  const l = left(bidder);
  if (state.human === l || state.human === partnerOf(l)) {
    h.decisionBy = state.human;
    h.opinionBy = partnerOf(state.human as Seat);
  } else {
    h.opinionBy = l;
    h.decisionBy = partnerOf(l);
  }
  h.phase = 'opinion';
  h.toAct = h.opinionBy;
}

function sameAction(a: Action, b: Action): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length) return false;
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  return ka.every((k, i) => k === kb[i] && ra[k] === rb[k]);
}

/** Returns a new state; the one given is never written to. */
export function applyAction(state: GameState, action: Action): GameState {
  if (!legalActions(state).some((a) => sameAction(a, action))) {
    throw new IllegalActionError(`Illegal action ${JSON.stringify(action)} in phase ${state.hand.phase}`);
  }
  const h: HandState = { ...state.hand, calls: [...state.hand.calls], hands: state.hand.hands.map((c) => [...c]) };
  switch (action.type) {
    case 'pass':
    case 'bid': {
      const seat = action.seat;
      if (action.type === 'bid') {
        h.forced = seat === h.dealer && h.bid === null;
        h.bid = action.bid;
        h.bidder = seat;
        h.calls[seat] = action.bid;
      } else h.calls[seat] = 'pass';
      if (seat === h.dealer) {
        h.phase = 'trump';
        h.toAct = h.bidder;
      } else h.toAct = left(seat);
      break;
    }
    case 'trump': {
      h.trump = action.trump;
      if (h.bid === BIG_PEPPER) {
        const p = partnerOf(action.seat);
        h.mode = 'alone';
        h.sittingOut = p;
        h.setAside = [...(h.hands[p] as Card[])].sort((a, b) => a - b);
        h.hands[p] = [];
        afterDeclaration(state, h);
      } else {
        h.phase = 'partner';
        h.toAct = action.seat;
      }
      break;
    }
    case 'partner': {
      h.mode = action.mode;
      if (action.mode === 'together') afterDeclaration(state, h);
      else {
        h.phase = 'discard';
        h.toAct = action.seat;
      }
      break;
    }
    case 'discard': {
      h.hands[action.seat] = (h.hands[action.seat] as Card[]).filter((c) => c !== action.card);
      h.discard = action.card;
      h.phase = 'handover';
      h.toAct = partnerOf(action.seat);
      break;
    }
    case 'handover': {
      const p = action.seat;
      const bidder = partnerOf(p);
      h.setAside = (h.hands[p] as Card[]).filter((c) => c !== action.card).sort((a, b) => a - b);
      h.hands[p] = [];
      h.hands[bidder] = [...(h.hands[bidder] as Card[]), action.card].sort((a, b) => a - b);
      h.handedOver = action.card;
      h.sittingOut = p;
      afterDeclaration(state, h);
      break;
    }
    case 'opinion': {
      h.opinion = action.opinion;
      h.phase = 'decision';
      h.toAct = h.decisionBy;
      break;
    }
    case 'decide': {
      h.letGo = !action.play;
      if (action.play) {
        startPlay(h);
      } else return { ...finishHand(state, h, true), turn: state.turn + 1, hand: h };
      break;
    }
    case 'play': {
      const seat = action.seat;
      const trick = {
        ...(h.tricks[h.tricks.length - 1] as Trick),
        cards: [...(h.tricks[h.tricks.length - 1] as Trick).cards, action.card],
      };
      h.tricks = [...h.tricks.slice(0, -1), trick];
      h.hands[seat] = (h.hands[seat] as Card[]).filter((c) => c !== action.card);
      if (trick.cards.length === (h.sittingOut === null ? 4 : 3)) {
        let w = trick.leader;
        for (let i = trickWinnerIndex(trick.cards, h.trump as Trump); i > 0; i--) w = nextActive(h, w);
        trick.winner = w;
        h.tricksWon = [h.tricksWon[0] + (w % 2 === 0 ? 1 : 0), h.tricksWon[1] + (w % 2 === 1 ? 1 : 0)];
        h.phase = 'trickEnd';
        h.toAct = null;
      } else h.toAct = nextActive(h, seat);
      break;
    }
    case 'continue': {
      if (h.phase === 'handEnd') {
        if (state.winner !== null) {
          h.phase = 'gameOver';
          return { ...state, turn: state.turn + 1, hand: h };
        }
        // Deal from a copy: the rng of the state given must not move.
        const rng = [...state.rng] as RngState;
        const hands = dealHands(rng);
        return {
          ...state,
          rng,
          turn: state.turn + 1,
          hand: freshHand(h.number + 1, left(h.dealer), state.settings, hands),
        };
      }
      const winner = (h.tricks[h.tricks.length - 1] as Trick).winner as Seat;
      const bidder = h.bidder as Seat;
      // Six tricks end the hand; a pepper also ends it as soon as the other team wins a trick (5.9 rule 8).
      if (h.tricks.length === 6 || (isPepper(h.bid as Bid) && winner % 2 !== bidder % 2)) {
        return { ...finishHand(state, h, false), turn: state.turn + 1, hand: h };
      }
      h.tricks = [...h.tricks, { leader: winner, cards: [], winner: null }];
      h.phase = 'play';
      h.toAct = winner;
      break;
    }
    default:
      break;
  }
  return { ...state, turn: state.turn + 1, hand: h };
}

/** Sets the rules for the hands still to be dealt; the hand in progress keeps its own copy. Not a move, so `turn` stays. */
export function setSettings(state: GameState, settings: Settings): GameState {
  return { ...state, settings: { ...settings } };
}
