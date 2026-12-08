import type { Action, Card, SeatView, Trump } from '../engine/index.ts';

/** The bidder's choices so far. Kept on the screen and sent as one step, so closing the app loses only what was not sent. */
export interface Draft {
  hand: number;
  step: 'trump' | 'partner' | 'discard';
  trump: Trump | null;
  mode: 'together' | 'card' | null;
  discard: Card | null;
}

/** Starts at the step the engine is at, so a game saved part-way through a declaration opens at the right step. */
export function startDraft(view: SeatView): Draft {
  const step = view.phase === 'partner' || view.phase === 'discard' ? view.phase : 'trump';
  return {
    hand: view.handNumber,
    step,
    trump: step === 'trump' ? null : view.trump,
    mode: step === 'discard' ? 'card' : null,
    discard: null,
  };
}

/** The actions still to send, in order, or null while a choice is missing. What the engine already has is left out. */
export function draftActions(view: SeatView, draft: Draft): Action[] | null {
  const { trump, mode, discard } = draft;
  if (trump === null) return null;
  const big = view.bid === 7;
  if (!big && mode === null) return null;
  if (!big && mode === 'card' && discard === null) return null;
  // The engine compares actions as JSON, so each is the very object from `legal` where the engine is at its step,
  // and otherwise a literal in the engine's key order (type, seat, field).
  const actions: Action[] = [];
  if (view.phase === 'trump') {
    const own = view.legal.find((a) => a.type === 'trump' && a.trump === trump);
    actions.push(own ?? { type: 'trump', seat: 0, trump });
  }
  if (!big && mode !== null && (view.phase === 'trump' || view.phase === 'partner')) {
    const own = view.legal.find((a) => a.type === 'partner' && a.mode === mode);
    actions.push(own ?? { type: 'partner', seat: 0, mode });
  }
  if (mode === 'card' && discard !== null) {
    const own = view.legal.find((a) => a.type === 'discard' && a.card === discard);
    actions.push(own ?? { type: 'discard', seat: 0, card: discard });
  }
  return actions;
}
