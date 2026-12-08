import { nextBelow, rngFromNumber, type Bid, type SeatView } from '../src/engine/index.ts';
import { ruleOfThumb } from '../src/bots/ruleOfThumb.ts';
import { decideWith } from '../src/bots/simulation.ts';
import { TUNING } from '../src/bots/tuning.ts';
import type { DecideOptions, Decision, Tuning } from '../src/bots/types.ts';

/** A player in the harness: the same shape as the player that ships. */
export type Player = (view: SeatView, seed: number) => Decision;

/**
 * A clock that stands still. Every simulation player of the harness thinks with it, so the 3-second cap never
 * cuts a decision short and every figure is the same on any machine, however busy. Gate 8 alone uses a real clock.
 */
export const NO_CLOCK: DecideOptions = { now: () => 0 };

const plain = (view: SeatView, action = ruleOfThumb(view)): Decision => ({
  action,
  estimate: null,
  chance: null,
  note: null,
});

/** The simulation player with the numbers that ship, or with others while tuning. */
export const simulation =
  (tuning: Tuning = TUNING): Player =>
  (view, seed) =>
    decideWith(tuning, view, seed, NO_CLOCK);

/** Version 1. */
export const rule: Player = (view) => plain(view);

/** Any legal action, with equal chances. */
export const random: Player = (view, seed) =>
  plain(view, view.legal[nextBelow(rngFromNumber(seed), view.legal.length)]);

/** Gate 7: always the highest bid available; everything else as version 1. */
export const highestBid: Player = (view) => {
  const bids = view.legal.filter((a) => a.type === 'bid');
  return plain(view, bids.length > 0 ? bids[bids.length - 1] : ruleOfThumb(view));
};

/** Reported: one level above what the simulation player would bid; everything else as the simulation player. */
export const oneOver =
  (tuning: Tuning = TUNING): Player =>
  (view, seed) => {
    const d = decideWith(tuning, view, seed, NO_CLOCK);
    if (view.phase !== 'bidding') return d;
    const want: Bid = d.action.type === 'bid' ? (Math.min(d.action.bid + 1, 7) as Bid) : view.settings.lowestBid;
    const higher = view.legal.find((a) => a.type === 'bid' && a.bid === want);
    return higher === undefined ? d : { action: higher, estimate: null, chance: null, note: d.note };
  };

/** Reported: version 1 before the first lead, the simulation player's cards after it. */
export const hybrid =
  (tuning: Tuning = TUNING): Player =>
  (view, seed) =>
    view.phase === 'play' ? decideWith(tuning, view, seed, NO_CLOCK) : plain(view);

/** `name=value` changes one number; `bidThresholds.5=0.8` changes one entry of a list. */
export function withOverrides(tuning: Tuning, pairs: string[]): Tuning {
  const out = structuredClone(tuning) as unknown as Record<string, number | number[]>;
  for (const pair of pairs) {
    const [name, value] = pair.split('=');
    const [key, index] = (name ?? '').split('.');
    const number = Number(value);
    if (key === undefined || !(key in out) || !Number.isFinite(number)) throw new Error(`Cannot apply ${pair}`);
    if (index === undefined) out[key] = number;
    else (out[key] as number[])[Number(index)] = number;
  }
  return out as unknown as Tuning;
}
