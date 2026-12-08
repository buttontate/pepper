import { describe, expect, it } from 'vitest';
import { rngFromSeed } from '../src/engine/index.ts';
import { COUNTS, FAMILIES, GATE_PREFIX, TUNING_PREFIX, gateSeed, tuningSeed, type Family } from './seeds.ts';

describe('the seeds of the evaluation (7.5)', () => {
  const families = Object.keys(FAMILIES) as Family[];

  it('builds seeds the engine accepts, a list of its own for each gate', () => {
    expect([gateSeed('legal', 0), gateSeed('strength', 1999), tuningSeed(255)]).toEqual([
      'a1010000000000000000000000000000',
      'a10400000000000000000000000007cf',
      'b20000000000000000000000000000ff',
    ]);
    for (const family of families) expect(() => rngFromSeed(gateSeed(family, 4_000_000))).not.toThrow();
    const seeds = families.flatMap((family) => [0, 1, 2].map((i) => gateSeed(family, i)));
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  it('keeps the gate seeds and the tuning seeds apart: no seed can be both', () => {
    expect(GATE_PREFIX).not.toBe(TUNING_PREFIX);
    for (const family of families) expect(gateSeed(family, 7).startsWith(GATE_PREFIX)).toBe(true);
    expect(tuningSeed(7).startsWith(TUNING_PREFIX)).toBe(true);
  });

  it('fixes in advance how much each gate plays, as spec 7.5 says', () => {
    expect(COUNTS).toMatchObject({
      legal: 10_000,
      searchPositions: 1_000,
      strength: 2_000,
      sameBidding: 2_000,
      random: 200,
      selfPlay: 1_000,
      wild: 300,
      oneOver: 300,
      groupMinimum: 400,
      forcedMinimum: 20,
    });
  });
});
