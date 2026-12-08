// eval/gates/timing.test.ts
import { describe, expect, it } from 'vitest';
import type { Phase } from '../../src/engine/index.ts';
import { MAX_MS, P95_MS, QUOTAS, judge, runTiming, timingPositions } from './timing.ts';

describe('quick (7.5 gate 8)', () => {
  const positions = timingPositions();
  const fast = new Array<number>(19).fill(100);

  it('times a fixed set of 400 positions that covers every kind of decision, each with more than one legal option', () => {
    const kinds: Phase[] = ['bidding', 'trump', 'partner', 'discard', 'handover', 'opinion', 'decision', 'play'];
    expect(Object.keys(QUOTAS).sort()).toEqual([...kinds].sort());
    expect(positions).toHaveLength(400);
    for (const kind of kinds) expect(positions.filter((p) => p.view.phase === kind)).toHaveLength(QUOTAS[kind]!);
    expect(positions.every((p) => p.view.legal.length > 1)).toBe(true);
    expect(timingPositions()).toEqual(positions);
  });

  it('passes when 95% of the decisions finish within 300 milliseconds and none takes more than 1 second', () => {
    expect([P95_MS, MAX_MS]).toEqual([300, 1000]);
    expect(judge([...fast, 900], 0, 0)).toEqual({
      positions: 20,
      p95: 100,
      max: 900,
      capped: 0,
      errors: 0,
      passed: true,
    });
    expect(judge([900, ...fast.slice(1), 301, 301], 0, 0)).toMatchObject({ positions: 21, p95: 301, passed: false });
    expect(judge([...fast, 1001], 0, 0)).toMatchObject({ p95: 100, max: 1001, passed: false });
    expect(judge([...new Array<number>(19).fill(300), 1000], 0, 0).passed).toBe(true); // the bars themselves pass
  });

  it('fails on a decision that was capped or fell back after an error', () => {
    expect([judge(fast, 1, 0).passed, judge(fast, 0, 1).passed, judge(fast, 0, 0).passed]).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('times each decision on its own, after a warm-up that is not timed', { timeout: 60_000 }, () => {
    let at = 0;
    const clock = () => (at += 7); // every reading is 7 ms after the last, so every decision appears to take 7 ms
    const some = positions.filter((_, i) => i % 50 === 0);
    expect(runTiming(some, clock)).toEqual({ positions: 8, p95: 7, max: 7, capped: 0, errors: 0, passed: true });
    expect(at).toBe(7 * 2 * 8);
  });
});
