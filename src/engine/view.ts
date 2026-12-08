import { hashSeed } from './rng.ts';
import { legalActions } from './game.ts';
import type { GameState, Seat, SeatView } from './types.ts';

/** What one seat may know, built field by field so a field added to the hand state never reaches a view by accident. */
export function viewFor(state: GameState, seat: Seat): SeatView {
  const h = state.hand;
  const knowsHandOver = h.bidder !== null && (seat === h.bidder || seat === (((h.bidder + 2) % 4) as Seat));
  return {
    seat,
    human: state.human,
    settings: { ...h.settings },
    scores: [state.scores[0], state.scores[1]],
    winner: state.winner,
    history: state.history.map((r) => ({
      ...r,
      tricks: [...r.tricks],
      points: [...r.points],
      scoresAfter: [...r.scoresAfter],
    })),
    handNumber: h.number,
    dealer: h.dealer,
    phase: h.phase,
    toAct: h.toAct,
    hand: [...(h.hands[seat] ?? [])],
    cardCounts: h.hands.map((cards) => cards.length),
    calls: [...h.calls],
    bid: h.bid,
    bidder: h.bidder,
    forced: h.forced,
    trump: h.trump,
    mode: h.mode,
    sittingOut: h.sittingOut,
    myDiscard: seat === h.bidder ? h.discard : null,
    handedOver: knowsHandOver ? h.handedOver : null,
    opinionBy: h.opinionBy,
    opinion: h.opinion,
    decisionBy: h.decisionBy,
    letGo: h.letGo,
    tricks: h.tricks.map((t) => ({ leader: t.leader, cards: [...t.cards], winner: t.winner })),
    tricksWon: [h.tricksWon[0], h.tricksWon[1]],
    result:
      h.result === null
        ? null
        : {
            ...h.result,
            tricks: [...h.result.tricks],
            points: [...h.result.points],
            scoresAfter: [...h.result.scoresAfter],
          },
    legal: h.toAct === seat ? legalActions(state).filter((a) => a.type !== 'continue') : [],
  };
}

/** A seed for one decision: the same game, turn and seat always give the same number. */
export function decisionSeed(state: GameState, seat: Seat): number {
  return hashSeed(state.seed, state.hand.number, state.turn, seat);
}
