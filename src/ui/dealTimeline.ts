// When each part of a new hand's deal happens, as the table shows it (6.3 step 1). Pure: it only does sums.
import type { CSSProperties } from 'react';
import type { Seat } from '../engine/index.ts';

export interface Flight {
  seat: Seat;
  leaves: number;
  lands: number;
}

export interface DealTimeline {
  /** How long the shuffle at the dealer lasts, from 0. */
  shuffleFor: number;
  /** The 24 cards in the order dealt. */
  flights: Flight[];
  /** By seat: when each of its six cards lands, in the order dealt. */
  lands: number[][];
  /** When the human's six cards turn over together, and for how long. */
  turnOver: number;
  turnFor: number;
}

/*
 * Each part is a fixed share of the deal's length, so that Relaxed is Normal, slower. At Normal (1500 ms): the riffle
 * takes 300 ms; a card then leaves every 37.5 ms and is 150 ms in the air, so that the cards stream round the table and
 * the last lands at 1312 ms; the human's six turn over in 150 ms as soon as their sixth is in; and the hand rests a
 * moment before the controller lets anyone call.
 */
const SHUFFLE = 0.2;
const EVERY = 0.025;
const FLIGHT = 0.1;
const TURN = 0.1;

/** The deal of `ms` milliseconds by `dealer`: one card at a time, clockwise from the dealer's left (5.4). */
export function dealTimeline(dealer: Seat, ms: number): DealTimeline {
  const flights = Array.from({ length: 24 }, (_, i): Flight => {
    const leaves = ms * (SHUFFLE + EVERY * i);
    return { seat: ((dealer + 1 + i) % 4) as Seat, leaves, lands: leaves + ms * FLIGHT };
  });
  const lands = [0, 1, 2, 3].map((seat) => flights.filter((f) => f.seat === seat).map((f) => f.lands));
  const human = lands[0] ?? [];
  return { shuffleFor: ms * SHUFFLE, flights, lands, turnOver: Math.max(...human), turnFor: ms * TURN };
}

/** Numbers handed to the style sheet's animations: `cssVars({ lands: 300 }, 'ms')` is `--lands: 300ms`. */
export const cssVars = (values: Record<string, number>, unit: 'ms' | 'px' | ''): CSSProperties =>
  Object.fromEntries(Object.entries(values).map(([name, n]) => [`--${name}`, `${n}${unit}`])) as CSSProperties;
