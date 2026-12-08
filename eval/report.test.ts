// eval/report.test.ts
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/bots/tuning.ts';
import { KINDS, type Counts, type HandSummary, type ItemRecord, type Kind } from './gates/long.ts';
import type { TimingResult } from './gates/timing.ts';
import { buildReport, groupOf, repeatable, toMarkdown, type Machine, type QuickGates } from './report.ts';

const hand = (over: Partial<HandSummary> = {}): HandSummary => ({
  bidder: 1,
  bid: 4,
  forced: false,
  trump: 0,
  mode: 'together',
  letGo: false,
  success: true,
  estimate: 0.9,
  winsIfLetGo: false,
  opinion: 'maybe',
  tookTrick: true,
  ...over,
});
const record = (kind: Kind, index: number, over: Partial<ItemRecord> = {}): ItemRecord => ({
  kind,
  index,
  games: 1,
  wins: 0,
  illegal: 0,
  capped: 0,
  errors: 0,
  hands: [],
  ...over,
});
const many = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
const QUICK: QuickGates = {
  fair: { passed: true, positions: 80, different: 0 },
  search: { passed: true, positions: 1000, disagreements: 0 },
  forced: { passed: true, positions: 27, unproved: 0, wrong: 0 },
};
const TIMING: TimingResult = { positions: 400, p95: 120, max: 180, capped: 0, errors: 0, passed: true };
const MACHINE: Machine = { platform: 'linux', arch: 'x64', cpu: 'a test machine', threads: 4, node: 'v26.4.0' };
const NONE = Object.fromEntries(KINDS.map((k) => [k, 0])) as Counts;
const EXPECTED: Counts = {
  ...NONE,
  legal: 2,
  strength: 20,
  sameBidding: 2,
  random: 20,
  selfPlay: 1,
  extraBig: 500,
  wild: 1,
  oneOver: 2,
};

/** A set of records on which every gate passes. Big pepper has 100 bids in self-play and takes the rest from extra hands. */
function passing(): ItemRecord[] {
  const selfPlay = [
    ...many(400, (i) => hand({ success: i < 330 })), // with partner: estimated 90%, succeeded 82.5%
    ...many(400, (i) =>
      hand({ bid: 5, mode: 'card', estimate: 0.8, success: i < 300, opinion: 'yes', tookTrick: i < 360 }),
    ),
    ...many(400, (i) =>
      hand({ bid: 6, mode: 'card', estimate: 0.85, success: i < 340, opinion: 'no', tookTrick: i < 40 }),
    ),
    ...many(100, () => hand({ bid: 7, mode: 'alone', estimate: 0.95 })),
    ...many(40, (i) =>
      hand({ bid: 3, forced: true, estimate: 0.3, success: i < 10, trump: 3, opinion: null, tookTrick: null }),
    ),
    ...many(60, () => hand({ bid: 4, letGo: true, estimate: 0.9 })),
  ];
  const wild = [
    ...many(100, (i) => hand({ bidder: 0, bid: 7, mode: 'alone', letGo: i < 5, estimate: null })),
    ...many(30, () => hand({ bidder: 0, bid: 7, mode: 'alone', trump: 3, estimate: null })),
    ...many(20, () => hand({ bidder: 0, bid: 7, mode: 'alone', winsIfLetGo: true, estimate: null })),
    ...many(50, () => hand({ letGo: true })),
  ];
  return [
    record('legal', 0),
    record('legal', 1),
    ...many(20, (i) => record('strength', i, { games: 2, wins: i < 2 ? 2 : 1 })), // 22 of 40
    record('sameBidding', 0, { games: 2, wins: 1 }),
    record('sameBidding', 1, { games: 2, wins: 2 }),
    ...many(20, (i) => record('random', i, { wins: i < 19 ? 1 : 0 })), // 19 of 20
    record('selfPlay', 0, { hands: selfPlay }),
    ...many(500, (i) =>
      record('extraBig', i, {
        hands: [
          hand(
            i % 5 === 0 ? { bid: 6, mode: 'card' } : { bid: 7, mode: 'alone', estimate: 0.95, success: i % 10 !== 1 },
          ),
        ],
      }),
    ),
    record('wild', 0, { hands: wild }),
    record('oneOver', 0, { wins: 1 }),
    record('oneOver', 1),
  ];
}
const build = (records: ItemRecord[], timing: TimingResult | null = TIMING, machine = MACHINE, quick = QUICK) =>
  buildReport({ records, expected: EXPECTED, quick, timing, sourceHash: 'abc', tuning: TUNING, machine });
const change = (kind: Kind, index: number, over: (r: ItemRecord) => Partial<ItemRecord>) =>
  passing().map((r) => (r.kind === kind && r.index === index ? { ...r, ...over(r) } : r));

describe('the evaluation report (7.5)', () => {
  it('passes when every gate passes, and carries what plan 5 reads', () => {
    const r = build(passing());
    expect(r).toMatchObject({
      sourceHash: 'abc',
      passed: true,
      tuning: TUNING,
      machine: MACHINE,
      faults: { capped: 0, errors: 0, illegal: 0 },
    });
    expect(Object.keys(r.gates)).toEqual([
      'legal',
      'fair',
      'search',
      'strength',
      'random',
      'calibrated',
      'wild',
      'quick',
      'forced',
    ]);
    expect(r.gates.legal).toEqual({ passed: true, hands: 2, illegal: 0 });
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it('measures gate 4 and gate 5 against their bars: 55% and 95% (7.5 gates 4 and 5)', () => {
    expect(build(passing()).gates).toMatchObject({
      strength: { passed: true, of: 40, count: 22, share: 0.55 },
      random: { passed: true, of: 20, count: 19, share: 0.95 },
    });
    expect(build(change('strength', 0, () => ({ wins: 1 })))).toMatchObject({
      passed: false,
      gates: { strength: { passed: false, count: 21 } },
    });
    expect(build(change('random', 0, () => ({ wins: 0 })))).toMatchObject({
      passed: false,
      gates: { random: { passed: false, count: 18 } },
    });
  });

  it('groups bids by the final bid and how the hand was played, and holds each group to 10 points (7.5 gate 6)', () => {
    const hands = [
      hand(),
      hand({ bid: 3, forced: true }),
      hand({ bid: 5, mode: 'card' }),
      hand({ bid: 6, mode: 'together' }),
      hand({ bid: 6, mode: 'card' }),
      hand({ bid: 7, mode: 'alone' }),
    ];
    expect(hands.map(groupOf)).toEqual(['partner', 'partner', 'alone', 'little', 'little', 'big']);
    const g = build(passing()).gates.calibrated.groups;
    expect(g.partner).toMatchObject({ bids: 500, dealt: 0, added: 0, passed: true }); // 400 chosen, 40 forced, 60 let go
    expect(g.partner.estimate).toBeCloseTo((440 * 0.9 + 40 * 0.3 + 20 * 0.9) / 500, 9);
    expect(g.partner.succeeded).toBeCloseTo((330 + 10 + 60) / 500, 9);
    expect([g.alone.bids, g.alone.passed, g.little.bids, g.little.passed]).toEqual([400, true, 400, true]);
    const off = change('selfPlay', 0, (r) => ({
      hands: r.hands.map((h) => (h.bid === 5 ? { ...h, estimate: 0.9 } : h)),
    })); // 90% against 75%
    expect(build(off).gates.calibrated).toMatchObject({
      passed: false,
      groups: { alone: { passed: false }, partner: { passed: true } },
    });
  });

  it('fills a rare group from the extra hands, in order, only until it holds 400 bids (7.5 gate 6)', () => {
    const big = build(passing()).gates.calibrated.groups.big;
    expect(big).toMatchObject({ bids: 400, dealt: 375, added: 300, passed: true }); // every fifth extra hand ended as a little pepper
    expect(big.succeeded).toBeCloseTo((100 + 300 - 38) / 400, 9);
    const few = build(passing().filter((r) => r.kind !== 'extraBig' || r.index < 100));
    expect(few.gates.calibrated).toMatchObject({
      passed: false,
      groups: { big: { bids: 180, dealt: 100, added: 80, passed: false } },
    });
  });

  it('holds opinions to their bars: yes takes a trick 80% of the time or more, no 20% or less (7.5 gate 6)', () => {
    const o = build(passing()).gates.calibrated.opinions;
    expect([o.yes, o.no]).toEqual([
      { of: 400, count: 360, share: 0.9 },
      { of: 400, count: 40, share: 0.1 },
    ]);
    const wrong = change('selfPlay', 0, (r) => ({
      hands: r.hands.map((h) => (h.opinion === 'no' ? { ...h, tookTrick: true } : h)),
    }));
    expect(build(wrong).gates.calibrated.passed).toBe(false);
  });

  it("counts the wild player's own bids that could be let go, not in clubs and not worth the game, and how many were (7.5 gate 7)", () => {
    expect(build(passing()).gates.wild).toEqual({ passed: true, games: 1, of: 100, count: 5, share: 0.05 });
    const fooled = change('wild', 0, (r) => ({ hands: r.hands.map((h, i) => (i === 5 ? { ...h, letGo: true } : h)) }));
    expect(build(fooled).gates.wild).toMatchObject({ passed: false, count: 6 });
  });

  it('takes the reported figures from the self-play games alone, never from the extra hands (7.5 "Reported")', () => {
    const r = build(passing()).reported;
    const none = { of: 0, count: 0, share: null };
    const byLevel = {
      1: none,
      2: none,
      3: { of: 40, count: 0, share: 0 },
      4: { of: 460, count: 0, share: 0 },
      5: { of: 400, count: 400, share: 1 },
      6: { of: 400, count: 400, share: 1 },
    };
    expect(r.takesCard).toEqual({ of: 1400, count: 800, share: 800 / 1400, bigPepper: 100, byLevel });
    expect([r.chosen3to5, r.forced]).toEqual([
      { of: 860, count: 690, share: 690 / 860 },
      { of: 40, count: 10, share: 0.25 },
    ]);
    expect([r.chosen3to5LetGo, r.chosen3to5Clubs]).toEqual([
      { of: 860, count: 60, share: 60 / 860 },
      { of: 0, count: 0, share: null },
    ]);
    expect([r.peppers, r.letGo]).toEqual([
      { of: 500, count: 440, share: 0.88 },
      { of: 1360, count: 60, share: 60 / 1360 },
    ]);
    expect([r.sameBidding, r.oneOver]).toEqual([
      { of: 4, count: 3, share: 0.75 },
      { of: 2, count: 1, share: 0.5 },
    ]);
  });

  it('does not pass with a capped decision, an error, an illegal action, work missing, or a quick gate failed', () => {
    for (const fault of ['capped', 'errors', 'illegal'] as const)
      expect(build(change('oneOver', 0, () => ({ [fault]: 1 })))).toMatchObject({
        passed: false,
        faults: { [fault]: 1 },
      });
    for (const kind of KINDS.filter((k) => EXPECTED[k] > 0)) {
      const records = passing();
      records.splice(
        records.findIndex((r) => r.kind === kind),
        1,
      );
      expect([kind, build(records).passed]).toEqual([kind, false]);
    }
    expect(build(passing(), { ...TIMING, max: 1200, passed: false }).passed).toBe(false);
    expect(
      build(passing(), TIMING, MACHINE, { ...QUICK, fair: { passed: false, positions: 80, different: 1 } }).passed,
    ).toBe(false);
  });

  it('gives the same report whatever order the records arrive in, so that any number of parts merge to the same figures', () => {
    const whole = passing();
    const parts = [1, 10, 11, 12, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((k) => whole.filter((_, i) => i % 12 === k - 1)); // twelve parts, as a folder lists their files
    expect(build(parts)).toEqual(build(whole));
    expect(build([...whole].reverse())).toEqual(build(whole));
  });

  it('compares everything except the machine and the timing when two reports are checked against each other', () => {
    const here = build(passing());
    const there = build(passing(), null, { ...MACHINE, cpu: 'another machine', threads: 64 });
    expect(there.passed).toBe(true); // a merged report has no timing; gate 8 is run apart
    expect(repeatable(there)).toEqual(repeatable(here));
    expect(repeatable(build(change('oneOver', 1, () => ({ wins: 1 }))))).not.toEqual(repeatable(here));
  });

  it('writes the report in plain words, with the share of bids on which the bidder takes a card first', () => {
    const text = toMarkdown(build(passing()));
    expect(text.indexOf('## How often your partner takes a card')).toBeGreaterThan(0);
    expect(text.indexOf('## How often your partner takes a card')).toBeLessThan(text.indexOf('## The nine gates'));
    expect(text).toContain('the bidder took a card and played alone on 800: **57.1%** of all bids');
    expect(text).toContain(
      'By the level of the bid: 3, 0.0% of 40; 4, 0.0% of 460; 5, 100.0% of 400; little pepper, 100.0% of 400.',
    );
    for (const gate of [
      '1. Legal',
      '2. Fair',
      '3. The search agrees with the engine',
      '4. Stronger than rule of thumb',
      '5. Far stronger than random',
      '6. Calibrated',
      '7. Not fooled by wild bidding',
      '8. Quick',
      '9. Right when the answer is forced',
    ])
      expect(text).toContain(`| ${gate} |`);
    expect(text).toContain('every gate passed');
    expect(toMarkdown(build(passing().slice(1)))).toContain('NOT PASSED');
  });
});
