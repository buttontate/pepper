// eval/gates/forced.test.ts
import { describe, expect, it } from 'vitest';
import { COUNTS } from '../seeds.ts';
import { loadForced, picked, proved } from './forced.ts';

describe('right when the answer is forced (7.5 gate 9)', () => {
  const positions = loadForced();

  it('keeps at least 20 positions, the three named ones among them', () => {
    expect(positions.length).toBeGreaterThanOrEqual(COUNTS.forcedMinimum);
    expect(positions.slice(0, 3).map((p) => p.name)).toEqual([
      'a hand that cannot fail a big pepper',
      'the trick that sets a pepper',
      'a let-go that would end the game',
    ]);
  });

  it.each(positions)('proves the best action again: $name', (p) => {
    expect(proved(p)).toBe(true);
  });

  it.each(positions)('picks the best action: $name', (p) => {
    expect(picked(p)).toBe(true);
  });
});
