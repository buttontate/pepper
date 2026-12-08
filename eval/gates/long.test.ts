import { describe, expect, it } from 'vitest';
import { maskOf } from '../../src/bots/bits.ts';
import { bestTrump } from '../../src/bots/count.ts';
import { bidForCount } from '../../src/bots/ruleOfThumb.ts';
import { TUNING } from '../../src/bots/tuning.ts';
import { runItems, shardOf } from '../pool.ts';
import { COUNTS, SMALL, gateSeed } from '../seeds.ts';
import { EXTRA_BIDS, KINDS, extraDeal, inOrder, itemsFor, runItem, type Counts } from './long.ts';

const counts = (from: Partial<Counts>): Counts => Object.fromEntries(KINDS.map((k) => [k, from[k] ?? 0])) as Counts;
const SMALL_RUN = { tuning: TUNING, seeds: 'gate', maxHands: 2 } as const;

describe('the long gates, in small (7.5 gates 1, 4, 5, 6 and 7 and the reported figures)', () => {
  const items = itemsFor(counts(SMALL));
  const full = itemsFor(counts(COUNTS));

  it('lists the work of a full evaluation: 21,000 items, in the order of the kinds', () => {
    expect(full).toHaveLength(21_000);
    expect([full[0], full[9_999], full[10_000], full[20_999]]).toEqual([
      { kind: 'legal', index: 0 },
      { kind: 'legal', index: 9_999 },
      { kind: 'strength', index: 0 },
      { kind: 'oneOver', index: 299 },
    ]);
    expect(items.map((i) => i.kind)).toEqual(['legal', 'legal', 'legal', 'legal', ...KINDS.slice(1)]);
  });

  it(
    'plays every kind without an illegal action, a capped decision or an error, the same in one thread, in two, and in parts',
    { timeout: 300_000 },
    async () => {
      const records = await runItems(items, SMALL_RUN, 0);
      expect(records.map((r) => [r.kind, r.index])).toEqual(items.map((i) => [i.kind, i.index]));
      for (const r of records) {
        expect([r.kind, r.illegal, r.capped, r.errors]).toEqual([r.kind, 0, 0, 0]);
        expect(r.games).toBe(r.kind === 'strength' || r.kind === 'sameBidding' ? 2 : 1);
        expect(r.hands.length > 0).toBe(r.kind === 'selfPlay' || r.kind.startsWith('extra') || r.kind === 'wild');
      }
      for (const h of records.find((r) => r.kind === 'selfPlay')!.hands) {
        expect(h.estimate).toBeGreaterThanOrEqual(0);
        expect(h.estimate).toBeLessThanOrEqual(1);
        expect(h.opinion === null).toBe(h.trump === 3);
        expect(h.tookTrick === null).toBe(h.opinion === null);
      }
      expect(records.find((r) => r.kind === 'wild')!.hands.every((h) => h.bid === 7)).toBe(true);
      const some = items.filter((i) => i.kind === 'legal' || i.kind === 'extraBig');
      const expected = records.filter((r) => r.kind === 'legal' || r.kind === 'extraBig');
      expect(await runItems(some, SMALL_RUN, 2)).toEqual(expected);
      const parts = [
        await runItems(shardOf(some, 2, 2), SMALL_RUN, 0),
        await runItems(shardOf(some, 1, 2), SMALL_RUN, 0),
      ];
      expect(inOrder(parts.flat())).toEqual(expected);
    },
  );

  it('splits the work into equal parts that together are the whole, each with some of every kind', () => {
    const parts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => shardOf(full, k, 12));
    expect(parts.map((p) => p.length)).toEqual(new Array<number>(12).fill(1750));
    const blank = { games: 0, wins: 0, illegal: 0, capped: 0, errors: 0, hands: [] };
    expect(inOrder(parts.flat().map((i) => ({ ...i, ...blank }))).map(({ kind, index }) => ({ kind, index }))).toEqual(
      full,
    );
    for (const part of parts) for (const kind of KINDS) expect(part.some((i) => i.kind === kind)).toBe(true);
  });

  it('deals an extra hand with one strong hand of the kind wanted, the same for the same seed (7.5 gate 6)', () => {
    for (const kind of ['extraPartner', 'extraAlone', 'extraLittle', 'extraBig'] as const) {
      const levels = EXTRA_BIDS[kind]!;
      for (let i = 0; i < 20; i++) {
        const deal = extraDeal(gateSeed(kind, i), levels);
        const calls = deal.hands.map((hand) => bidForCount(bestTrump(maskOf(hand), false).count2, null, 3, false));
        expect(calls.some((call) => call !== 'pass' && levels.includes(call))).toBe(true);
        expect(deal.hands.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
        expect(extraDeal(gateSeed(kind, i), levels)).toEqual(deal);
      }
    }
  });

  it('uses the other family of seeds for tuning', () => {
    const gate = runItem({ kind: 'extraBig', index: 0 }, { tuning: TUNING, seeds: 'gate' });
    const tuning = runItem({ kind: 'extraBig', index: 0 }, { tuning: TUNING, seeds: 'tuning' });
    expect([gate.games, tuning.games, tuning.illegal, tuning.errors]).toEqual([1, 1, 0, 0]);
    expect(tuning.hands).not.toEqual(gate.hands);
  });
});
