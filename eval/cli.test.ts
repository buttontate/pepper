// eval/cli.test.ts
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sourceHash } from '../scripts/source-hash.ts';
import { TUNING } from '../src/bots/tuning.ts';
import { main, mergeCode, partsProblem, type ShardFile } from './cli.ts';
import { KINDS, type Counts } from './gates/long.ts';
import { buildReport, type Report } from './report.ts';

const dir = mkdtempSync(join(tmpdir(), 'pepper-cli-'));
const HASH = sourceHash();
const part = (over: Partial<ShardFile> = {}): ShardFile => ({
  shard: 1,
  of: 1,
  small: true,
  sourceHash: HASH,
  tuning: TUNING,
  records: [],
  ...over,
});
/** A new folder holding these parts, named as `shard` names them. */
const folder = (name: string, parts: ShardFile[]): string => {
  const at = join(dir, name);
  mkdirSync(at);
  for (const p of parts) writeFileSync(join(at, `shard-${p.shard}-of-${p.of}.json`), JSON.stringify(p));
  return at;
};
const NONE = Object.fromEntries(KINDS.map((k) => [k, 0])) as Counts;
const QUICK = {
  fair: { passed: true, positions: 80, different: 0 },
  search: { passed: true, positions: 1000, disagreements: 0 },
  forced: { passed: true, positions: 27, unproved: 0, wrong: 0 },
};
const MACHINE = { platform: 'linux', arch: 'x64', cpu: 'a test machine', threads: 4, node: 'v26.4.0' };
/** A report that passed, as `all` would write it. */
const GOOD: Report = {
  ...buildReport({
    records: [],
    expected: NONE,
    quick: QUICK,
    timing: { positions: 400, p95: 120, max: 180, capped: 0, errors: 0, passed: true },
    sourceHash: HASH,
    tuning: TUNING,
    machine: MACHINE,
  }),
  passed: true,
};

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});
afterAll(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe('the command line that plan 5 runs', () => {
  it('shard makes its --out folder when it is missing, and writes its part there', async () => {
    const out = join(dir, 'fresh', 'eval-results');
    expect(existsSync(out)).toBe(false);
    expect(await main(['shard', '1', '14', '--out', out, '--small', '--threads', '0'])).toBe(0); // the first of the 14 small items: one hand
    const written = JSON.parse(readFileSync(join(out, 'shard-1-of-14.json'), 'utf8')) as ShardFile;
    expect([written.shard, written.of, written.small, written.sourceHash, written.records.map((r) => r.kind)]).toEqual([
      1,
      14,
      true,
      HASH,
      ['legal'],
    ]);
  });

  it('merge refuses, with exit code 1, when a part is missing, a part was made from other sources or numbers, or small and full parts are mixed', async () => {
    expect(await main(['merge', folder('missing', [part({ shard: 2, of: 2 })]), '--small'])).toBe(1);
    expect(await main(['merge', folder('sources', [part({ sourceHash: 'f'.repeat(64) })]), '--small'])).toBe(1);
    expect(
      await main([
        'merge',
        folder('numbers', [part({ tuning: { ...TUNING, dealsPlay: TUNING.dealsPlay + 1 } })]),
        '--small',
      ]),
    ).toBe(1);
    expect(await main(['merge', folder('mixed', [part({ small: false })]), '--small'])).toBe(1);
    expect(partsProblem([part({ shard: 2, of: 2 }), part({ shard: 1, of: 2 })], HASH, TUNING, true)).toBeNull();
    expect(partsProblem([part({ shard: 1, of: 2 }), part({ shard: 1, of: 2 })], HASH, TUNING, true)).not.toBeNull(); // the same part twice
  });

  it('merge exits 1 when its figures differ from the report it is compared with', { timeout: 60_000 }, async () => {
    const other = join(dir, 'other.json');
    writeFileSync(other, JSON.stringify({ ...GOOD, sourceHash: 'f'.repeat(64) }));
    const at = folder('compare', [part()]);
    expect(await main(['merge', at, '--small', '--compare', other])).toBe(1);
    expect([existsSync(join(at, 'report.json')), existsSync(join(at, 'report.md'))]).toEqual([true, true]);
  });

  it('merge exits 0 only when the merged report passed, the figures match, and the report compared with passed (with --small: no faults)', () => {
    expect([mergeCode(GOOD, GOOD, false), mergeCode(GOOD, null, false)]).toEqual([0, 0]);
    expect(mergeCode({ ...GOOD, passed: false }, GOOD, false)).toBe(1); // a gate failed in the merged report
    expect(mergeCode(GOOD, { ...GOOD, passed: false }, false)).toBe(1); // the committed report did not pass
    expect(
      mergeCode(
        GOOD,
        { ...GOOD, reported: { ...GOOD.reported, oneOver: { of: 300, count: 1, share: 1 / 300 } } },
        false,
      ),
    ).toBe(1);
    expect(mergeCode(GOOD, { ...GOOD, gates: { ...GOOD.gates, quick: null } }, false)).toBe(1); // the committed report never measured gate 8
    expect(mergeCode(GOOD, { ...GOOD, gates: { ...GOOD.gates, quick: null } }, true)).toBe(0);
    expect(mergeCode({ ...GOOD, passed: false }, { ...GOOD, passed: false }, true)).toBe(0);
    expect(mergeCode({ ...GOOD, faults: { capped: 0, errors: 1, illegal: 0 } }, null, true)).toBe(1);
  });

  it('answers a command or arguments it does not understand with the usage and exit code 2', async () => {
    expect(await main(['evaluate'])).toBe(2);
    expect(await main(['shard', '3', '2', '--out', join(dir, 'never')])).toBe(2);
    expect(await main(['merge'])).toBe(2);
  });
});
