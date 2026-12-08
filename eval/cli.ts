import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TUNING } from '../src/bots/tuning.ts';
import type { Tuning } from '../src/bots/types.ts';
import { sourceHash } from '../scripts/source-hash.ts';
import { KINDS, itemsFor, type Counts, type ItemRecord } from './gates/long.ts';
import { runTiming } from './gates/timing.ts';
import { withOverrides } from './players.ts';
import { runItems, shardOf } from './pool.ts';
import { buildReport, repeatable, runQuick, toMarkdown, type Machine, type Report } from './report.ts';
import { COUNTS, SMALL, TUNE } from './seeds.ts';

const USAGE = `Usage:
  node eval/cli.ts all [--small]                 every gate and figure; writes evaluation/report.json and report.md
  node eval/cli.ts shard <k> <n> --out <dir> [--small]     the k-th of n equal parts of the long gates
  node eval/cli.ts merge <dir> --compare <file> [--small]  merges the parts and compares with a report made by all
  node eval/cli.ts timing                        gate 8 alone, on this machine
  node eval/cli.ts tune [name=value ...]         the current numbers, or a candidate, on tuning seeds
Options: --threads <n> (default: every core)`;

const SMALL_NOTE = 'A small run plays too little to judge the gates. It only shows that everything runs.';

/** One part of a run, as `shard` writes it. */
export interface ShardFile {
  shard: number;
  of: number;
  small: boolean;
  sourceHash: string;
  tuning: Tuning;
  records: ItemRecord[];
}

/** Why `merge` refuses these parts, or null when they can be merged: every part of one run, made from these sources and numbers. */
export function partsProblem(parts: ShardFile[], hash: string, tuning: Tuning, small: boolean): string | null {
  const n = parts[0]?.of ?? 0;
  const shards = new Set(parts.map((p) => p.shard));
  if (n === 0 || parts.length !== n || parts.some((p) => p.of !== n) || shards.size !== n)
    return `Expected every part of ${n} parts, found ${parts.length}`;
  if (parts.some((p) => p.sourceHash !== hash)) return 'A part was made from other sources than this checkout';
  if (parts.some((p) => JSON.stringify(p.tuning) !== JSON.stringify(tuning)))
    return 'A part was made with other numbers than this checkout';
  if (parts.some((p) => p.small !== small)) return 'Small parts and full parts cannot be mixed';
  return null;
}

const noFaults = (r: Report): boolean => r.faults.capped + r.faults.errors + r.faults.illegal === 0;

/** Do two reports give the same figures? Everything but `passed`, the machine and the timing must be equal. */
export function sameFigures(a: Report, b: Report): boolean {
  return JSON.stringify(repeatable(a)) === JSON.stringify(repeatable(b));
}

/**
 * The exit code of `merge`: 0 only when the merged report passed and, with a report to compare, the figures are the
 * same and that report passed too, having measured gate 8. With `small`, "passed" means only that there were no faults.
 */
export function mergeCode(merged: Report, compared: Report | null, small: boolean): number {
  const fine = (r: Report): boolean => (small ? noFaults(r) : r.passed);
  // A full comparison also needs a report that measured gate 8 (one from `merge` or `tune` did not).
  const measured = (r: Report): boolean => small || r.gates.quick !== null;
  return fine(merged) && (compared === null || (sameFigures(merged, compared) && fine(compared) && measured(compared)))
    ? 0
    : 1;
}

const counts = (from: Partial<Counts>): Counts => Object.fromEntries(KINDS.map((k) => [k, from[k] ?? 0])) as Counts;
const machine = (): Machine => ({
  platform: process.platform,
  arch: process.arch,
  cpu: cpus()[0]?.model ?? 'unknown',
  threads: availableParallelism(),
  node: process.version,
});
const progress = (total: number) => (done: number) => {
  if (done % Math.max(1, Math.floor(total / 100)) === 0 || done === total)
    process.stderr.write(`\r${done} of ${total} `);
};
const save = (dir: string, report: Report): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(dir, 'report.md'), toMarkdown(report));
};

/** Runs one command. Returns the exit code: 0 success, 1 failure or refusal, 2 a command or arguments not understood. */
export async function main(argv: string[]): Promise<number> {
  const option = (name: string): string | undefined => {
    const at = argv.indexOf(name);
    return at < 0 ? undefined : argv[at + 1];
  };
  const threads = Number(option('--threads') ?? availableParallelism());
  /** --small: the small version of the long gates, two hands a game. It shows that everything runs and judges nothing. */
  const small = argv.includes('--small');
  const run = { tuning: TUNING, seeds: 'gate', maxHands: small ? 2 : undefined } as const;
  const usage = (): number => {
    console.error(USAGE);
    return 2;
  };

  const all = async (): Promise<number> => {
    const expected = counts(small ? SMALL : COUNTS);
    const items = itemsFor(expected);
    const records = await runItems(items, run, threads, progress(items.length));
    const report = buildReport({
      records,
      expected,
      quick: runQuick(),
      timing: runTiming(),
      sourceHash: sourceHash(),
      tuning: TUNING,
      machine: machine(),
    });
    save(small ? 'eval-results/small' : 'evaluation', report);
    console.log('\n' + toMarkdown(report));
    if (small) console.log(SMALL_NOTE);
    return (small ? noFaults(report) : report.passed) ? 0 : 1;
  };

  const shard = async (): Promise<number> => {
    const k = Number(argv[1]);
    const n = Number(argv[2]);
    const out = option('--out');
    if (!(Number.isInteger(k) && Number.isInteger(n) && k >= 1 && k <= n) || out === undefined) return usage();
    const items = shardOf(itemsFor(counts(small ? SMALL : COUNTS)), k, n);
    const records = await runItems(items, run, threads, progress(items.length));
    const file: ShardFile = { shard: k, of: n, small, sourceHash: sourceHash(), tuning: TUNING, records };
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `shard-${k}-of-${n}.json`), JSON.stringify(file) + '\n');
    return 0;
  };

  const merge = (): number => {
    const dir = argv[1];
    if (dir === undefined || dir.startsWith('--')) return usage();
    const parts = readdirSync(dir)
      .filter((f) => /^shard-\d+-of-\d+\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as ShardFile);
    const hash = sourceHash();
    const problem = partsProblem(parts, hash, TUNING, small);
    if (problem !== null) {
      console.error(`${problem}. Nothing was merged.`);
      return 1;
    }
    const report = buildReport({
      records: parts.flatMap((p) => p.records),
      expected: counts(small ? SMALL : COUNTS),
      quick: runQuick(),
      timing: null,
      sourceHash: hash,
      tuning: TUNING,
      machine: machine(),
    });
    save(dir, report);
    console.log(toMarkdown(report));
    if (small) console.log(SMALL_NOTE);
    const comparePath = option('--compare');
    const compared = comparePath === undefined ? null : (JSON.parse(readFileSync(comparePath, 'utf8')) as Report);
    if (compared !== null)
      console.log(
        sameFigures(report, compared)
          ? `The figures match ${comparePath}.`
          : `The figures DIFFER from ${comparePath}. Compare it with ${join(dir, 'report.json')}.`,
      );
    return mergeCode(report, compared, small);
  };

  const timing = (): number => {
    const t = runTiming();
    console.log(
      `Gate 8 on ${machine().cpu}: ${t.positions} positions, 95% within ${t.p95.toFixed(0)} ms, slowest ${t.max.toFixed(0)} ms, capped ${t.capped}, errors ${t.errors}: ${t.passed ? 'pass' : 'FAIL'}`,
    );
    return t.passed ? 0 : 1;
  };

  const tune = async (): Promise<number> => {
    const tuning = withOverrides(
      TUNING,
      argv.slice(1).filter((a) => a.includes('=')),
    );
    const expected = counts(TUNE);
    const items = itemsFor(expected);
    const records = await runItems(items, { tuning, seeds: 'tuning' }, threads, progress(items.length));
    const empty = { passed: true, positions: 0 };
    const quick = {
      fair: { ...empty, different: 0 },
      search: { ...empty, disagreements: 0 },
      forced: { ...empty, unproved: 0, wrong: 0 },
    };
    const report = buildReport({
      records,
      expected,
      quick,
      timing: null,
      sourceHash: 'tuning seeds',
      tuning,
      machine: machine(),
    });
    console.log('\nTUNING SEEDS. This is not an evaluation: gates 1 to 3, 5 and 7 to 9 were not run.\n');
    console.log(toMarkdown(report));
    return 0;
  };

  const commands: Record<string, () => number | Promise<number>> = { all, shard, merge, timing, tune };
  const command = commands[argv[0] ?? ''];
  return command === undefined ? usage() : command();
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await main(process.argv.slice(2));
