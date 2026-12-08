import { describe, expect, it } from 'vitest';
import { COUNTS } from '../seeds.ts';
import { checkSearch, searchPosition } from './search.ts';

describe('the search agrees with the engine (7.5 gate 3)', () => {
  const checks = Array.from({ length: COUNTS.searchPositions }, (_, i) => checkSearch(searchPosition(i)));
  const count = (want: (c: (typeof checks)[number]) => boolean) => checks.filter(want).length;

  it('predicts the tricks and the points of its own best line on all 1,000 positions, and the first leader where a hand starts', () => {
    expect(checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('covers four and three players, suit and no trump, pepper and not, both lead settings', () => {
    for (const n of [
      count((c) => c.players === 4),
      count((c) => c.players === 3),
      count((c) => c.trump === 4),
      count((c) => c.trump !== 4),
      count((c) => c.bid >= 6),
      count((c) => c.bid < 6),
    ])
      expect(n).toBeGreaterThanOrEqual(100);
    expect(count((c) => c.trump === 4 && c.lead === 'left')).toBeGreaterThanOrEqual(50);
    expect(count((c) => c.trump === 4 && c.lead === 'bidder')).toBeGreaterThanOrEqual(50);
    expect(count((c) => c.bid >= 6 && c.predicted === 6)).toBeGreaterThanOrEqual(5); // some peppers that are made
    expect(count((c) => c.firstLead)).toBeGreaterThanOrEqual(40);
    expect(count((c) => c.firstLead && c.trump === 4 && c.lead === 'left')).toBeGreaterThanOrEqual(3); // the left of the bidder leads
  });
});
