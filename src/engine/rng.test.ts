// src/engine/rng.test.ts
import { describe, expect, it } from 'vitest';
import { dealHands, hashSeed, nextBelow, nextUint32, rngFromNumber, rngFromSeed } from './rng.ts';

const SEED = '000102030405060708090a0b0c0d0e0f';

describe('seeded generator', () => {
  it('repeats exactly for a seed (8.2)', () => {
    const rng = rngFromSeed(SEED);
    expect(rng).toEqual([2283471683, 1420322149, 3375026540, 2089881863]);
    expect([1, 2, 3, 4, 5].map(() => nextUint32(rng))).toEqual([
      3437847403, 43778790, 3003251434, 382563150, 1555088186,
    ]);
    expect(rngFromSeed('00000000000000000000000000000000')).toEqual([2445186478, 2630378388, 233408357, 2276848731]);
  });

  it('accepts only 32 lower-case hex characters as a seed', () => {
    for (const bad of ['', 'abc', SEED.toUpperCase(), SEED + '0', SEED.slice(1) + 'g']) {
      expect(() => rngFromSeed(bad)).toThrow();
    }
  });

  it('gives computer players a separate stream', () => {
    expect(rngFromNumber(12345)).toEqual([1456961826, 1062202847, 4076748201, 317991008]);
    expect(rngFromNumber(0)).not.toEqual(rngFromSeed('00000000000000000000000000000000'));
    expect(hashSeed(SEED, 1, 0, 0)).toBe(2233372651);
    expect(hashSeed(SEED, 1, 0, 1)).toBe(396557102);
    expect(hashSeed(SEED, 2, 7, 3)).toBe(343640556);
  });

  it('draws whole numbers below n without bias', () => {
    const rng = rngFromSeed(SEED);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) counts[nextBelow(rng, 6)]!++;
    expect(counts).toEqual([9932, 10003, 9878, 10045, 10113, 10029]);
  });

  it('deals every card to every seat equally often (8.3, 11.1 item 11)', () => {
    const rng = rngFromSeed(SEED);
    const seen = Array.from({ length: 4 }, () => new Array<number>(24).fill(0));
    for (let n = 0; n < 100_000; n++) {
      const hands = dealHands(rng);
      expect(hands.map((h) => h.length)).toEqual([6, 6, 6, 6]);
      hands.forEach((hand, seat) =>
        hand.forEach((card) => {
          seen[seat]![card]!++;
        }),
      );
    }
    for (const seat of seen) {
      for (const count of seat) {
        expect(count).toBeGreaterThanOrEqual(24_400);
        expect(count).toBeLessThanOrEqual(25_600);
      }
    }
  });
});
