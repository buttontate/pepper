// scripts/workflows.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Step {
  run?: string;
  uses?: string;
  with?: Record<string, unknown>;
}
interface Job {
  needs?: string | string[];
  if?: string;
  permissions?: Record<string, string>;
  container?: string;
  environment?: { name: string };
  strategy?: { 'fail-fast': boolean; matrix: { k: number[] } };
  steps: Step[];
}
interface Workflow {
  on: Record<string, { branches?: string[]; paths?: string[] } | null>;
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
}

const FILES = ['check-and-deploy.yml', 'evaluate.yml', 'old-browsers.yml'];
/** The only actions a workflow may use, each at the major version listed in Global Constraints. */
const ACTIONS = [
  'actions/checkout@v7',
  'actions/setup-node@v7',
  'actions/upload-pages-artifact@v5',
  'actions/deploy-pages@v5',
  'actions/upload-artifact@v7',
  'actions/download-artifact@v8',
];
const load = (file: string) =>
  parse(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8')) as Workflow;
/** What each step does: its command, or the action it uses. */
const doing = (job: Job | undefined) => (job?.steps ?? []).map((s) => s.run ?? s.uses ?? '');
/** True when every entry of `wanted` is a step of the job, in that order. */
function inOrder(job: Job | undefined, wanted: string[]): boolean {
  const at = wanted.map((w) => doing(job).indexOf(w));
  return at.every((x, i) => x >= 0 && (i === 0 || x > (at[i - 1] as number)));
}

describe('the workflows', () => {
  it.each(FILES)("%s uses only GitHub's own actions, can only read the repository, and never commits", (file) => {
    const wf = load(file);
    expect(wf.permissions).toEqual({ contents: 'read' });
    for (const [name, job] of Object.entries(wf.jobs)) {
      // A job either declares nothing (and keeps the read-only default) or, for deploy alone, adds exactly the two Pages grants.
      if (name === 'deploy')
        expect(job.permissions ?? { pages: 'write', 'id-token': 'write' }).toEqual({
          pages: 'write',
          'id-token': 'write',
        });
      else for (const level of Object.values(job.permissions ?? {})) expect(['read', 'none']).toContain(level);
      for (const step of job.steps) {
        if (step.uses !== undefined) expect(ACTIONS).toContain(step.uses);
        expect(step.run ?? '').not.toMatch(/\bgit (push|commit|tag)\b|\bgh /);
      }
    }
  });

  it('checks every push (10), in three jobs side by side, with everything spec section 10 lists', () => {
    const wf = load('check-and-deploy.yml');
    expect(Object.keys(wf.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(wf.on.push).toBeNull(); // every branch, every path
    expect(inOrder(wf.jobs.check, ['npm ci', 'npm run check', 'npm run check:floor', 'node eval/cli.ts timing'])).toBe(
      true,
    );
    expect(inOrder(wf.jobs.slow, ['npm ci', 'npm run test:slow'])).toBe(true);
    expect(inOrder(wf.jobs.browser, ['npm ci', 'npx playwright install --with-deps chromium', 'npm run e2e'])).toBe(
      true,
    );
    for (const name of ['check', 'slow', 'browser']) expect(wf.jobs[name]?.needs).toBeUndefined();
  });

  it('deploys only from main, only after every check, and only past the report gate (10)', () => {
    const { jobs } = load('check-and-deploy.yml');
    expect(jobs.build?.if).toBe("github.ref == 'refs/heads/main'");
    expect(jobs.build?.needs).toEqual(['check', 'slow', 'browser']);
    expect(
      inOrder(jobs.build, [
        'npm ci',
        'node scripts/check-report.ts',
        'npm run build',
        'actions/upload-pages-artifact@v5',
      ]),
    ).toBe(true);
    expect(jobs.build?.steps.find((s) => s.uses === 'actions/upload-pages-artifact@v5')?.with).toEqual({
      path: 'dist',
    });
    expect(jobs.deploy?.needs).toBe('build');
    expect(jobs.deploy?.environment?.name).toBe('github-pages');
    expect(doing(jobs.deploy)).toEqual(['actions/deploy-pages@v5']);
    expect(jobs.deploy?.permissions).toEqual({ pages: 'write', 'id-token': 'write' });
    for (const name of ['check', 'slow', 'browser', 'build']) expect(jobs[name]?.permissions).toBeUndefined();
  });

  it('repeats the evaluation in twelve parts and compares it with the committed report (7.5)', () => {
    const wf = load('evaluate.yml');
    expect(Object.keys(wf.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(wf.on.push).toEqual({ branches: ['main'], paths: ['src/engine/**', 'src/bots/**', 'eval/**'] });
    expect(wf.jobs.part?.strategy).toEqual({
      'fail-fast': false,
      matrix: { k: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    });
    expect(
      inOrder(wf.jobs.part, [
        'npm ci',
        'node eval/cli.ts shard ${{ matrix.k }} 12 --out eval-results',
        'actions/upload-artifact@v7',
      ]),
    ).toBe(true);
    expect(wf.jobs.compare?.needs).toBe('part');
    expect(
      inOrder(wf.jobs.compare, [
        'npm ci',
        'actions/download-artifact@v8',
        'node eval/cli.ts merge eval-results --compare evaluation/report.json',
      ]),
    ).toBe(true);
  });

  it('loads the built app in the old engines, inside the image that still has them, only when asked (11.1 item 9)', () => {
    const wf = load('old-browsers.yml');
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
    expect(inOrder(wf.jobs.build, ['npm ci', 'npm run build', 'actions/upload-artifact@v7'])).toBe(true);
    expect(wf.jobs.smoke?.needs).toBe('build');
    expect(wf.jobs.smoke?.container).toBe('mcr.microsoft.com/playwright:v1.19.2-focal');
    expect(inOrder(wf.jobs.smoke, ['actions/download-artifact@v8', 'npm ci', 'node smoke.mjs ../dist'])).toBe(true);
  });
});
