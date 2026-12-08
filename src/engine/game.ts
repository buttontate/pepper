import type { Bid } from './bids.ts';
import type { Card } from './cards.ts';
import { dealHands, nextBelow, rngFromSeed } from './rng.ts';
import type { Action, GameState, HandState, Seat, Settings } from './types.ts';

export const DEFAULT_SETTINGS: Settings = { lowestBid: 3, noTrumpLead: 'left' };

export class IllegalActionError extends Error {}

const left = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;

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

/** The actions the seat to act may take, in a fixed order. Phases after bidding come in later tasks. */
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
      for (let b = from; b <= 7; b++) out.push({ type: 'bid', seat, bid: b as Bid });
      return out;
    }
    default:
      return [];
  }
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
  const h: HandState = { ...state.hand, calls: [...state.hand.calls] };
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
    default:
      break;
  }
  return { ...state, turn: state.turn + 1, hand: h };
}
