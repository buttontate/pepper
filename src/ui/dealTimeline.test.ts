import { describe, expect, it } from 'vitest';
import type { Seat } from '../engine/index.ts';
import { dealTimeline, type DealTimeline } from './dealTimeline.ts';

const DEALERS = [0, 1, 2, 3] as const;
/** Every time in a timeline, in a fixed order, so that two timelines can be compared one time with another. */
const times = (t: DealTimeline): number[] => [
  t.shuffleFor,
  ...t.flights.flatMap((f) => [f.leaves, f.lands]),
  ...t.lands.flat(),
  t.turnOver,
  t.turnFor,
];

describe('the deal, as the table shows it (6.3 step 1)', () => {
  it.each(DEALERS)('deals clockwise from the left of dealer %i, six to a seat (5.4, 6.3 step 1)', (dealer) => {
    const t = dealTimeline(dealer, 1500);
    expect(t.flights.map((f) => f.seat)).toEqual(Array.from({ length: 24 }, (_, i) => (dealer + 1 + i) % 4));
    expect(t.lands.map((at) => at.length)).toEqual([6, 6, 6, 6]);
  });
  it.each(DEALERS)("gives each seat its own cards' landing times, in the order dealt (dealer %i)", (dealer) => {
    const t = dealTimeline(dealer, 1500);
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      expect(t.lands[seat]).toEqual(t.flights.filter((f) => f.seat === seat).map((f) => f.lands));
    }
  });
  it.each(DEALERS)(
    "shuffles first, then sends the cards one after another, and turns the human's over once all six are in (dealer %i)",
    (dealer) => {
      const t = dealTimeline(dealer, 1500);
      expect(t.shuffleFor).toBeGreaterThan(0);
      expect(t.flights[0]!.leaves).toBeGreaterThanOrEqual(t.shuffleFor);
      t.flights.slice(1).forEach((f, i) => expect(f.leaves).toBeGreaterThan(t.flights[i]!.leaves));
      for (const f of t.flights) expect(f.lands).toBeGreaterThan(f.leaves);
      expect(t.turnOver).toBeGreaterThanOrEqual(Math.max(...t.lands[0]!));
      expect(t.turnFor).toBeGreaterThan(0);
    },
  );
  it.each([1500, 2000])('ends everything within the %i ms the controller holds (6.5)', (ms) => {
    for (const dealer of DEALERS) {
      const t = dealTimeline(dealer, ms);
      for (const f of t.flights) expect(f.lands).toBeLessThanOrEqual(ms);
      expect(t.turnOver + t.turnFor).toBeLessThanOrEqual(ms);
    }
  });
  it('stretches in proportion to its length: Relaxed is Normal, slower', () => {
    for (const dealer of DEALERS) {
      const normal = times(dealTimeline(dealer, 1500));
      const relaxed = times(dealTimeline(dealer, 2000));
      relaxed.forEach((time, i) => expect(Math.abs(time - (normal[i]! * 4) / 3)).toBeLessThanOrEqual(1));
    }
  });
});
