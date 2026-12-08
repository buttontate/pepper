import type { Tuning } from '../src/bots/types.ts';
import { checkFair } from './gates/fair.ts';
import { loadForced, picked, proved } from './gates/forced.ts';
import { KINDS, inOrder, type HandSummary, type ItemRecord, type Kind } from './gates/long.ts';
import { checkSearch, searchPosition } from './gates/search.ts';
import type { TimingResult } from './gates/timing.ts';
import { COUNTS } from './seeds.ts';

/** The bars of spec 7.5. */
export const BARS = { strength: 0.55, random: 0.95, calibration: 0.1, yes: 0.8, no: 0.2, wild: 0.05 } as const;

export interface Share {
  of: number;
  count: number;
  /** count / of, or null when `of` is 0. */
  share: number | null;
}
const share = (count: number, of: number): Share => ({ of, count, share: of === 0 ? null : count / of });

export const GROUPS = ['partner', 'alone', 'little', 'big'] as const;
/** The levels at which a bidder may take a card: every bid but big pepper. */
export const LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type Level = (typeof LEVELS)[number];
export type Group = (typeof GROUPS)[number];

export interface GroupFigure {
  bids: number;
  /** Extra hands looked at, and how many of them were added to the group. */
  dealt: number;
  added: number;
  estimate: number | null;
  succeeded: number | null;
  passed: boolean;
}

export interface QuickGates {
  fair: { passed: boolean; positions: number; different: number };
  search: { passed: boolean; positions: number; disagreements: number };
  forced: { passed: boolean; positions: number; unproved: number; wrong: number };
}

export interface Machine {
  platform: string;
  arch: string;
  cpu: string;
  threads: number;
  node: string;
}

export interface Report {
  sourceHash: string;
  passed: boolean;
  tuning: Tuning;
  machine: Machine;
  /** Decisions cut short by the cap, decisions that fell back after an error, and illegal actions. All must be 0. */
  faults: { capped: number; errors: number; illegal: number };
  gates: {
    legal: { passed: boolean; hands: number; illegal: number };
    fair: QuickGates['fair'];
    search: QuickGates['search'];
    strength: { passed: boolean } & Share;
    random: { passed: boolean } & Share;
    calibrated: {
      passed: boolean;
      groups: Record<Group, GroupFigure>;
      opinions: { yes: Share; maybe: Share; no: Share };
    };
    wild: { passed: boolean; games: number } & Share;
    /** null in a merged report: timing is measured apart, by the `timing` command. */
    quick: TimingResult | null;
    forced: QuickGates['forced'];
  };
  reported: {
    /** The bids on which the bidder took a card, of all bids in self-play; bigPepper: the bids of 7 beside them; byLevel: the same share at each level 1 to 6. */
    takesCard: Share & { bigPepper: number; byLevel: Record<Level, Share> };
    chosen3to5: Share;
    forced: Share;
    chosen3to5LetGo: Share;
    chosen3to5Clubs: Share;
    peppers: Share;
    letGo: Share;
    sameBidding: Share;
    oneOver: Share;
  };
}

/** Gates 2, 3 and 9, which take seconds and run in this thread. */
export function runQuick(): QuickGates {
  const fair = Array.from({ length: COUNTS.fairPositions }, (_, i) => checkFair(i));
  const different = fair.filter((c) => !c.sameView || !c.sameDecision).length;
  const search = Array.from({ length: COUNTS.searchPositions }, (_, i) => checkSearch(searchPosition(i)));
  const disagreements = search.filter((c) => !c.ok).length;
  const positions = loadForced();
  const unproved = positions.filter((p) => !proved(p)).length;
  const wrong = positions.filter((p) => !picked(p)).length;
  return {
    fair: { passed: different === 0, positions: fair.length, different },
    search: { passed: disagreements === 0, positions: search.length, disagreements },
    forced: {
      passed: positions.length >= COUNTS.forcedMinimum && unproved === 0 && wrong === 0,
      positions: positions.length,
      unproved,
      wrong,
    },
  };
}

export function groupOf(h: HandSummary): Group {
  return h.bid === 7 ? 'big' : h.bid === 6 ? 'little' : h.mode === 'card' ? 'alone' : 'partner';
}

const EXTRA: Record<Group, Kind> = {
  partner: 'extraPartner',
  alone: 'extraAlone',
  little: 'extraLittle',
  big: 'extraBig',
};

/**
 * Builds the report from the records of the long gates, in order. `expected` is how many items of each kind
 * a full run has; a gate whose records fall short of it fails.
 */
export function buildReport(input: {
  records: ItemRecord[];
  expected: Record<Kind, number>;
  quick: QuickGates;
  timing: TimingResult | null;
  sourceHash: string;
  tuning: Tuning;
  machine: Machine;
}): Report {
  const { expected, quick, timing } = input;
  const records = inOrder(input.records);
  const of = (kind: Kind): ItemRecord[] => records.filter((r) => r.kind === kind);
  const complete = (kind: Kind): boolean => of(kind).length === expected[kind];
  const sum = (rs: ItemRecord[], key: 'games' | 'wins' | 'illegal' | 'capped' | 'errors'): number =>
    rs.reduce((a, r) => a + r[key], 0);
  const faults = { capped: sum(records, 'capped'), errors: sum(records, 'errors'), illegal: sum(records, 'illegal') };

  const legal = { hands: sum(of('legal'), 'games'), illegal: sum(of('legal'), 'illegal') };
  const strength = share(sum(of('strength'), 'wins'), sum(of('strength'), 'games'));
  const random = share(sum(of('random'), 'wins'), sum(of('random'), 'games'));

  const selfPlay = of('selfPlay').flatMap((r) => r.hands);
  const groups = {} as Record<Group, GroupFigure>;
  for (const group of GROUPS) {
    const hands = selfPlay.filter((h) => groupOf(h) === group);
    let dealt = 0;
    let added = 0;
    for (const r of of(EXTRA[group])) {
      if (hands.length >= COUNTS.groupMinimum) break;
      dealt++;
      for (const h of r.hands) {
        if (groupOf(h) === group) {
          hands.push(h);
          added++;
        }
      }
    }
    const known = hands.every((h) => h.estimate !== null);
    const estimate =
      hands.length === 0 || !known ? null : hands.reduce((a, h) => a + (h.estimate as number), 0) / hands.length;
    const succeeded = hands.length === 0 ? null : hands.filter((h) => h.success).length / hands.length;
    const passed =
      hands.length >= COUNTS.groupMinimum &&
      estimate !== null &&
      succeeded !== null &&
      Math.abs(estimate - succeeded) <= BARS.calibration;
    groups[group] = { bids: hands.length, dealt, added, estimate, succeeded, passed };
  }
  const said = (o: 'yes' | 'maybe' | 'no'): Share => {
    const hands = selfPlay.filter((h) => h.opinion === o);
    return share(hands.filter((h) => h.tookTrick).length, hands.length);
  };
  const opinions = { yes: said('yes'), maybe: said('maybe'), no: said('no') };
  const opinionsPass =
    opinions.yes.share !== null &&
    opinions.yes.share >= BARS.yes &&
    opinions.no.share !== null &&
    opinions.no.share <= BARS.no;

  // The wild player's bids that the opponents may let go: not in clubs (5.8), and not worth the game if let go (7.3, 7.4).
  const wildBids = of('wild')
    .flatMap((r) => r.hands)
    .filter((h) => h.bidder === 0 && h.trump !== 3 && !h.winsIfLetGo);
  const wild = share(wildBids.filter((h) => h.letGo).length, wildBids.length);

  const chosen = selfPlay.filter((h) => h.bid <= 5 && !h.forced);
  const ok = (hands: HandSummary[]): Share => share(hands.filter((h) => h.success).length, hands.length);
  const mayLetGo = selfPlay.filter((h) => h.trump !== 3);
  const takes = (hands: HandSummary[]): Share => share(hands.filter((h) => h.mode === 'card').length, hands.length);
  const byLevel = Object.fromEntries(LEVELS.map((level) => [level, takes(selfPlay.filter((h) => h.bid === level))]));
  const reported = {
    takesCard: {
      ...takes(selfPlay),
      bigPepper: selfPlay.filter((h) => h.bid === 7).length,
      byLevel: byLevel as Record<Level, Share>,
    },
    chosen3to5: ok(chosen),
    forced: ok(selfPlay.filter((h) => h.forced)),
    chosen3to5LetGo: share(chosen.filter((h) => h.letGo).length, chosen.length),
    chosen3to5Clubs: ok(chosen.filter((h) => h.trump === 3)),
    peppers: ok(selfPlay.filter((h) => h.bid >= 6)),
    letGo: share(mayLetGo.filter((h) => h.letGo).length, mayLetGo.length),
    sameBidding: share(sum(of('sameBidding'), 'wins'), sum(of('sameBidding'), 'games')),
    oneOver: share(sum(of('oneOver'), 'wins'), sum(of('oneOver'), 'games')),
  };

  const gates: Report['gates'] = {
    legal: { passed: complete('legal') && legal.illegal === 0, ...legal },
    fair: quick.fair,
    search: quick.search,
    strength: {
      passed: complete('strength') && strength.share !== null && strength.share >= BARS.strength,
      ...strength,
    },
    random: { passed: complete('random') && random.share !== null && random.share >= BARS.random, ...random },
    calibrated: {
      passed: complete('selfPlay') && GROUPS.every((g) => groups[g].passed) && opinionsPass,
      groups,
      opinions,
    },
    wild: {
      passed: complete('wild') && wild.share !== null && wild.share <= BARS.wild,
      games: sum(of('wild'), 'games'),
      ...wild,
    },
    quick: timing,
    forced: quick.forced,
  };
  const all = [
    gates.legal,
    gates.fair,
    gates.search,
    gates.strength,
    gates.random,
    gates.calibrated,
    gates.wild,
    gates.forced,
  ];
  const passed =
    all.every((g) => g.passed) &&
    (timing === null || timing.passed) &&
    faults.capped === 0 &&
    faults.errors === 0 &&
    faults.illegal === 0 &&
    KINDS.every(complete);
  return {
    sourceHash: input.sourceHash,
    passed,
    tuning: input.tuning,
    machine: input.machine,
    faults,
    gates,
    reported,
  };
}

/** The part of a report that must come out the same on every machine and with any number of shards. */
export function repeatable(report: Report): unknown {
  const { sourceHash, tuning, faults, reported } = report;
  return { sourceHash, tuning, faults, gates: { ...report.gates, quick: null }, reported };
}

/** A count with comma thousands separators, whatever the machine's locale. */
const num = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = (s: Share | number | null): string => {
  const v = typeof s === 'number' || s === null ? s : s.share;
  return v === null ? 'none' : `${(v * 100).toFixed(1)}%`;
};
const mark = (passed: boolean): string => (passed ? 'pass' : 'FAIL');

/** The report in plain words, for the owner. */
export function toMarkdown(r: Report): string {
  const g = r.gates;
  const c = g.calibrated;
  const group = (name: string, f: GroupFigure): string =>
    `| ${name} | ${f.bids} (${f.added} from ${f.dealt} extra hands) | ${pct(f.estimate)} | ${pct(f.succeeded)} | ${mark(f.passed)} |`;
  const lines = [
    '# Computer players: evaluation report',
    '',
    `Result: **${r.passed ? 'every gate passed' : 'NOT PASSED'}**. Source hash \`${r.sourceHash}\`.`,
    `Run on ${r.machine.cpu} (${r.machine.threads} threads, ${r.machine.platform} ${r.machine.arch}, Node ${r.machine.node}).`,
    `Decisions cut short by the 3-second cap: ${r.faults.capped}. Decisions that fell back to the rule of thumb after an error: ${r.faults.errors}. Illegal actions: ${r.faults.illegal}. All three must be 0.`,
    '',
    '## How often your partner takes a card',
    '',
    `In ${r.reported.takesCard.of} hands of self-play, the bidder took a card and played alone on ${r.reported.takesCard.count}: **${pct(r.reported.takesCard)}** of all bids. A further ${r.reported.takesCard.bigPepper} bids were big pepper, which is always played alone. Each time the computer partner does either, the human sits the hand out.`,
    '',
    `By the level of the bid: ${LEVELS.filter((l) => r.reported.takesCard.byLevel[l].of > 0)
      .map(
        (l) =>
          `${l === 6 ? 'little pepper' : l}, ${pct(r.reported.takesCard.byLevel[l])} of ${r.reported.takesCard.byLevel[l].of}`,
      )
      .join('; ')}.`,
    '',
    '## The nine gates (spec 7.5)',
    '',
    '| Gate | Bar | Measured | Result |',
    '|---|---|---|---|',
    `| 1. Legal | no illegal action in ${num(COUNTS.legal)} hands | ${g.legal.illegal} in ${g.legal.hands} hands | ${mark(g.legal.passed)} |`,
    `| 2. Fair | same view and same decision when hidden cards are rearranged | ${g.fair.different} differences in ${g.fair.positions} positions | ${mark(g.fair.passed)} |`,
    `| 3. The search agrees with the engine | all of ${num(COUNTS.searchPositions)} positions | ${g.search.disagreements} disagreements in ${g.search.positions} | ${mark(g.search.passed)} |`,
    `| 4. Stronger than rule of thumb | at least ${pct(BARS.strength)} of ${num(COUNTS.strength * 2)} games (aim 60%) | ${pct(g.strength)} of ${g.strength.of} | ${mark(g.strength.passed)} |`,
    `| 5. Far stronger than random | at least ${pct(BARS.random)} of ${num(COUNTS.random)} games | ${pct(g.random)} of ${g.random.of} | ${mark(g.random.passed)} |`,
    `| 6. Calibrated | see the two tables below | | ${mark(c.passed)} |`,
    `| 7. Not fooled by wild bidding | at most ${pct(BARS.wild)} of the wild bids that may be let go | ${pct(g.wild)} of ${g.wild.of} bids in ${g.wild.games} games | ${mark(g.wild.passed)} |`,
    g.quick === null
      ? '| 8. Quick | 95% within 300 ms, none over 1 s | not measured in this report | |'
      : `| 8. Quick | 95% within 300 ms, none over 1 s | 95% within ${g.quick.p95.toFixed(0)} ms, slowest ${g.quick.max.toFixed(0)} ms, ${g.quick.positions} positions, on the machine above | ${mark(g.quick.passed)} |`,
    `| 9. Right when the answer is forced | every position on the list | ${g.forced.wrong} wrong and ${g.forced.unproved} unproved of ${g.forced.positions} | ${mark(g.forced.passed)} |`,
    '',
    `Gate 6, bids: the chance of success the bidder estimated against the share that succeeded (made, or let go). They may differ by ${BARS.calibration * 100} points and each group needs ${num(COUNTS.groupMinimum)} bids.`,
    '',
    '| Group | Bids | Estimated | Succeeded | Result |',
    '|---|---|---|---|---|',
    group('3 to 5 with partner', c.groups.partner),
    group('3 to 5 alone', c.groups.alone),
    group('Little pepper', c.groups.little),
    group('Big pepper', c.groups.big),
    '',
    'Gate 6, opinions: how often the cards of the player who gave the opinion took a trick.',
    '',
    '| Opinion | Times said | Took a trick | Bar |',
    '|---|---|---|---|',
    `| Yes | ${c.opinions.yes.of} | ${pct(c.opinions.yes)} | at least ${pct(BARS.yes)} |`,
    `| Maybe | ${c.opinions.maybe.of} | ${pct(c.opinions.maybe)} | none |`,
    `| No | ${c.opinions.no.of} | ${pct(c.opinions.no)} | at most ${pct(BARS.no)} |`,
    '',
    '## Reported figures (not tuned toward a number)',
    '',
    `From the ${num(COUNTS.selfPlay)} self-play games of gate 6, without the extra hands, unless the line says otherwise.`,
    '',
    '| Figure | Measured | Expected |',
    '|---|---|---|',
    `| Bids of 3 to 5 that were chosen, not forced: made or let go | ${pct(r.reported.chosen3to5)} of ${r.reported.chosen3to5.of} | 60% to 90% |`,
    `| Forced dealer bids: made or let go | ${pct(r.reported.forced)} of ${r.reported.forced.of} | |`,
    `| Chosen bids of 3 to 5 that were let go | ${pct(r.reported.chosen3to5LetGo)} of ${r.reported.chosen3to5LetGo.of} | |`,
    `| Chosen bids of 3 to 5 in clubs: made | ${pct(r.reported.chosen3to5Clubs)} of ${r.reported.chosen3to5Clubs.of} | |`,
    `| Peppers: made or let go | ${pct(r.reported.peppers)} of ${r.reported.peppers.of} | at least 70% |`,
    `| Bids let go, of those that may be let go | ${pct(r.reported.letGo)} of ${r.reported.letGo.of} | |`,
    `| The bidder takes a card | ${pct(r.reported.takesCard)} of ${r.reported.takesCard.of} | see the top of this report |`,
    `| Gate 4 with both teams bidding by the rule of thumb (card play alone) | ${pct(r.reported.sameBidding)} of ${r.reported.sameBidding.of} games | |`,
    `| A player that always bids one level too high: games won, in ${num(COUNTS.oneOver)} games | ${pct(r.reported.oneOver)} of ${r.reported.oneOver.of} | fewer than half |`,
    '',
    '## The numbers that shipped',
    '',
    '```json',
    JSON.stringify(r.tuning, null, 2),
    '```',
    '',
  ];
  return lines.join('\n');
}
