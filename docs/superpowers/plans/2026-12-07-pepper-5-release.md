# Pepper Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the finished game at its public address under the owner's GitHub account, behind checks that run on every push and a gate that keeps computer players which have not passed their evaluation away from players.

**Architecture:** Three GitHub Actions workflows, built only from GitHub's own actions: one checks every push and, on `main`, deploys to GitHub Pages; one repeats the full evaluation of the computer players in twelve parallel parts; one loads the app in the oldest supported browser engines. Three small Node tools, each a pure function behind a thin command line and tested by `npm test`: the deploy gate, a wrapper that acts on GitHub as the owner's account and no other, and an audit of the history that is about to become public. No workflow ever commits. The evaluation report is made on the developer's machine and committed with the code; GitHub repeats the evaluation and compares.

**Tech Stack:** GitHub Actions, GitHub Pages, the GitHub CLI (`gh`), Node 26, the `yaml` package (development only), Playwright (set up by plan 3).

**Spec:** `docs/superpowers/specs/2026-12-07-pepper-web-app-design.md`. This plan implements section 10 (hosting and deployment), 11.1 items 12 and 13, and 11.2 (the real-phone checklist). It also runs two checks in the place where the spec judges them: gate 8 of 7.5 on GitHub's runner, and the old browser engines of 11.1 item 9.

**Plan 5 of 5.** Plans 1 to 4 must be finished: `npm run check`, `npm run test:slow`, `npm run e2e` and `npm run check:floor` pass, and `evaluation/report.json` records a passed evaluation of the current code. Tasks 1 to 7 change nothing outside the working folder. Task 8 makes the code and the site public, and starts only when the owner says yes.

Three things are decided here: two that the spec leaves open, and one where the owner chose to depart from it.

- **Who commits the evaluation report.** The spec wants the full evaluation to write "a report kept in the repository", and it wants every commit in the public history to belong to the owner's account. A workflow that committed its own report would add commits by a robot account. So the developer runs `npm run eval` and commits the report together with the code. That committed run is the "full evaluation" of the spec's deploy rule, and the deploy is gated on it. The evaluation workflow then repeats the run on GitHub's machines and fails when a figure does not repeat. It does not hold up the deploy, which would otherwise wait an hour on every change to the engine. A failed repeat is a defect: the release steps (Task 7's README, Task 8 Step 9) say to watch for it and what to do.
- **The folder.** The spec calls the site's folder "a single build setting". The build needs none: plan 1 set Vite's `base` to `'./'`, so one build works from any folder and from the root of a domain.
- **The co-author line.** A commit made with the coding tool ends with a `Co-Authored-By` line that names the tool and its no-reply address. The spec wants no other account or email address in the history. Spec 10 says that "no other account or email address appears in the history". GitHub shows that line as a second author beside the owner on each commit, so the owner was asked, before any plan was committed, and chose to keep it. Spec 10 records the decision. That line is the one exception this plan allows.

## Global Constraints

- Host: GitHub Pages, deployed by a GitHub Actions workflow on every push to `main`. Cost: none, so the repository is public on a free account.
- Account: the owner's personal GitHub account, `buttontate`. The repository, the site and every commit in the public history belong to it. No workflow commits, tags or pushes. Commits are made only on the developer's machine, with the identity this repository already has. Never change the git identity, and never pass `--author`.
- Address: `https://buttontate.github.io/<repository>/`. The proposed repository name is `pepper`. The address is permanent once shared: the owner confirms the name in Task 8, and the repository is never renamed afterwards.
- Tasks 1 to 7: never push, never create a remote, never change git configuration, and run nothing that creates or changes anything on GitHub. The one thing read from GitHub's tools there is the list of accounts the GitHub CLI holds, by the audit of Task 5.
- Tasks 8 to 10: everything done on GitHub from this machine goes through `node scripts/as-owner.ts` (Task 4). A bare `gh` command is never used, because the default account of the GitHub CLI on a machine may be a different one.
- Workflows use only actions published by GitHub itself, at these major versions: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`.
- Every workflow declares `permissions: contents: read`. Only the deploy job adds `pages: write` and `id-token: write`.
- The checks on a push finish "in under about ten minutes" (spec section 10).
- "A deploy requires that the latest full evaluation for the current engine and computer-player code has passed" (spec section 10).
- Nothing public may hold an email address, a path on somebody's machine, or the name of any GitHub account but `buttontate`. That covers code, tests, documents and commit messages. The examples in this plan's tests are put together from parts for that reason. Write yours the same way. The one exception is the co-author line described above.
- This plan adds one development dependency, `yaml`, and no runtime dependency.
- Tests of the tools in `scripts/` sit beside them as `scripts/*.test.ts`. A test that pins a spec rule names it in its title.
- Run the commands of a block one at a time and stop at the first that fails. Where going on past a failure would do harm, above all a push after a failed audit, the commands are joined with `&&` so that a pasted block stops by itself.
- The test code in this plan is written for reading and its lines are long. Run `npm run format` before every commit, and expect it to re-wrap them.

## Review Focus

Five ways a release is most likely to hurt a player or the owner that section 10 does not spell out. Each is pinned by a test in the task named.

1. **The engine or the computer players changed, and nobody ran the evaluation again.** The push must still be checked, the site must keep its previous version, and the run must say what to do. Pinned in Task 1 (a report made from other code is refused) and Task 2 (the gate runs before the site is built).
2. **Something is created or pushed as the wrong GitHub account.** The CLI falls back to its default account when it is handed an empty token, and git asks the machine's credential manager, which may hold another account. Nothing may be created or pushed unless it is as `buttontate`. Pinned in Task 4.
3. **The history about to become public shows another identity, an email address or a path on a machine.** Once pushed, it cannot be taken back. Pinned in Task 5.
4. **A report that is missing, half written, of the wrong shape, or that records a failed gate.** None of them may let a deploy through. Pinned in Task 1. A report altered on purpose to look passed, with the right shape, is not something the gate can see: GitHub's repeat of the evaluation (Task 3) is what catches it.
5. **The public address still serves the previous version after a release.** The owner would then fail step 8 of the phone check through no fault of the app. The check of the public address compares the version on screen with the one just released. Pinned in Task 6.

## File Structure

```
scripts/
  check-report.ts        the deploy gate: is the committed evaluation report for this code, and did it pass
  as-owner.ts            runs GitHub CLI commands, and sets up git push, as the owner's account and no other
  audit-history.ts       refuses a history that shows another identity, an email address or a machine path
  check-report.test.ts, as-owner.test.ts, audit-history.test.ts
  workflows.test.ts      reads the three workflow files and pins what must never change in them
  docs.test.ts           the phone checklist matches the spec word for word; the README names the commands
.github/workflows/
  check-and-deploy.yml   every push: three check jobs side by side; on main: the gate, the build, the deploy
  evaluate.yml           the full evaluation in twelve parts, compared with the committed report
  old-browsers.yml       on demand: the built app in Chromium 100 and WebKit 15.4
e2e/
  live.spec.ts           the public address loads and plays (11.1 item 13)
docs/
  phone-checklist.md     the owner's ten-minute check (11.2) and its log
README.md
```

The tests of the tools sit in `scripts/`, not in `eval/`, so that changing one does not start the long evaluation (Task 3 runs it whenever `eval/` changes).

---

### Task 1: The deploy gate

**Files:**
- Create: `scripts/check-report.ts`
- Modify: `vitest.config.ts` (the `include` of the `unit` project)
- Test: `scripts/check-report.test.ts`

**Interfaces:**
- Consumes, from plan 2: `sourceHash(): string`, exported by `scripts/source-hash.ts`, a hash of the engine and computer-player sources that is the same on Windows and Linux; and `evaluation/report.json`, which holds at least `{ "sourceHash": string, "passed": boolean }`.
- Produces: `checkReport(reportText: string | null, currentHash: string): Verdict`, with `type Verdict = { ok: true } | { ok: false; reason: string }`; and the command `node scripts/check-report.ts [path]`, which exits 0 or 1. Task 2's workflow runs the command before it builds the site.

- [ ] **Step 1: Let unit tests sit beside the scripts**

In `vitest.config.ts`, the `include` of the project named `unit` becomes:

```ts
          include: ['src/**/*.test.ts', 'eval/**/*.test.ts', 'scripts/**/*.test.ts'],
```

- [ ] **Step 2: Write the failing test**

```ts
// scripts/check-report.test.ts
import { describe, expect, it } from 'vitest';
import { checkReport } from './check-report.ts';

const HASH = 'a'.repeat(64);
const report = (over: object = {}) => JSON.stringify({ sourceHash: HASH, passed: true, ...over });

describe('the deploy gate (spec section 10)', () => {
  it('lets a report through when it was made from this code and every gate passed', () => {
    expect(checkReport(report(), HASH)).toEqual({ ok: true });
  });

  it('stops a deploy when the engine or the computer players changed after the report was made', () => {
    expect(checkReport(report(), 'b'.repeat(64))).toEqual({
      ok: false,
      reason: expect.stringMatching(/changed after the evaluation report was made \(report a{12}, code b{12}\).*npm run eval/),
    });
  });

  it('stops a deploy when the report records a failed gate', () => {
    expect(checkReport(report({ passed: false }), HASH)).toEqual({ ok: false, reason: expect.stringContaining('failed gate') });
  });

  it('stops a deploy when the report is missing, unreadable or incomplete', () => {
    const broken = [null, '', 'not json', 'null', '{}', JSON.stringify({ sourceHash: HASH }), JSON.stringify({ sourceHash: HASH, passed: 'yes' })];
    for (const text of broken) expect(checkReport(text, HASH)).toMatchObject({ ok: false });
  });
});
```

- [ ] **Step 3: Run the test to see it fail**

Run: `npx vitest run scripts/check-report.test.ts`
Expected: FAIL, because `./check-report.ts` does not exist.

- [ ] **Step 4: Implement `checkReport` in `scripts/check-report.ts`**

The conditions are checked in this order, and the first that holds decides. `REMEDY` is the sentence ``Run `npm run eval` and commit evaluation/ together with the code.``

| Condition | `reason` |
|---|---|
| `reportText` is `null` | `There is no evaluation report. ` then `REMEDY` |
| it is not JSON | `The evaluation report is not valid JSON. ` then `REMEDY` |
| the parsed value has no string `sourceHash`, or no boolean `passed` | `The evaluation report has no usable sourceHash and passed fields. ` then `REMEDY` |
| `sourceHash` differs from `currentHash` | `The engine or the computer players changed after the evaluation report was made (report <first 12 characters of the report's hash>, code <first 12 of currentHash>). ` then `REMEDY` |
| `passed` is `false` | `The evaluation report records a failed gate. Nothing is deployed until every gate of spec 7.5 passes.` |

Anything else is `{ ok: true }`. The function reads no file and runs no program.

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run scripts/check-report.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 6: Add the command line to the same file**

It runs only when the file is the program being run, so that the test can import it: `import.meta.url === pathToFileURL(process.argv[1]).href`. The path is the first argument, or `evaluation/report.json`. A file that cannot be read counts as `null`. The current hash is `sourceHash()` from `./source-hash.ts`.

- On `{ ok: true }` it prints `The evaluation report matches the code (<first 12 characters of the hash>) and every gate passed.` and exits 0.
- Otherwise it prints `::error file=<path>::<reason>` on standard error and exits 1. GitHub shows a line of that form as an error at the top of the run.

- [ ] **Step 7: Try the command, both ways**

Run: `node scripts/check-report.ts`
Expected: `The evaluation report matches the code (` then twelve characters then `) and every gate passed.` If it fails instead, the committed report is stale: that is plan 2's last task, and it must be finished before this plan goes on.

Now add the line `// temporary` to the end of `src/bots/index.ts` and run it again.
Expected: exit code 1 and one line that starts `::error file=evaluation/report.json::The engine or the computer players changed after the evaluation report was made`.

Remove the line again. `git status --short src` prints nothing.

Run: `node scripts/check-report.ts no-such-file.json`
Expected: exit code 1 and `::error file=no-such-file.json::There is no evaluation report. Run` followed by the rest of `REMEDY`.

- [ ] **Step 8: Commit**

```bash
npm run format && npm run check
git add vitest.config.ts scripts/check-report.ts scripts/check-report.test.ts
git commit -m "Add the deploy gate: the evaluation report must be for this code and have passed"
```

### Task 2: The checks on every push, and the deploy

**Files:**
- Create: `.github/workflows/check-and-deploy.yml`
- Modify: `package.json`, `package-lock.json` (the `yaml` package)
- Test: `scripts/workflows.test.ts`

**Interfaces:**
- Consumes: the npm scripts `check` (plan 1), `test:slow` (plans 1 and 2), `e2e` (plans 3 and 4) and `check:floor` (plan 4); `node eval/cli.ts timing`, which runs gate 8 of spec 7.5 alone and exits non-zero when it fails (plan 2); `node scripts/check-report.ts` (Task 1); and `.node-version` (plan 1).
- Produces: the workflow named "Check and deploy". In `scripts/workflows.test.ts`: the list `FILES`, the list `ACTIONS`, and the helpers `load(file): Workflow`, `doing(job): string[]` and `inOrder(job, wanted): boolean`, which Task 3 extends.

- [ ] **Step 1: Add the package that reads YAML**

Run: `npm install --save-dev yaml@2.9.1`
Expected: `package.json` gains `"yaml": "^2.9.1"` under `devDependencies`.

- [ ] **Step 2: Write the failing test**

```ts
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

const FILES = ['check-and-deploy.yml'];
/** The only actions a workflow may use, each at the major version listed in Global Constraints. */
const ACTIONS = [
  'actions/checkout@v7',
  'actions/setup-node@v7',
  'actions/upload-pages-artifact@v5',
  'actions/deploy-pages@v5',
  'actions/upload-artifact@v7',
  'actions/download-artifact@v8',
];
const load = (file: string) => parse(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8')) as Workflow;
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
    for (const job of Object.values(wf.jobs)) {
      for (const step of job.steps) {
        if (step.uses !== undefined) expect(ACTIONS).toContain(step.uses);
        expect(step.run ?? '').not.toMatch(/\bgit (push|commit|tag)\b|\bgh /);
      }
    }
  });

  it('checks every push, in three jobs side by side, with everything spec section 10 lists', () => {
    const wf = load('check-and-deploy.yml');
    expect(Object.keys(wf.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(wf.on.push).toBeNull(); // every branch, every path
    expect(inOrder(wf.jobs.check, ['npm ci', 'npm run check', 'npm run check:floor', 'node eval/cli.ts timing'])).toBe(true);
    expect(inOrder(wf.jobs.slow, ['npm ci', 'npm run test:slow'])).toBe(true);
    expect(inOrder(wf.jobs.browser, ['npm ci', 'npx playwright install --with-deps chromium', 'npm run e2e'])).toBe(true);
    for (const name of ['check', 'slow', 'browser']) expect(wf.jobs[name]?.needs).toBeUndefined();
  });

  it('deploys only from main, only after every check, and only past the report gate', () => {
    const { jobs } = load('check-and-deploy.yml');
    expect(jobs.build?.if).toBe("github.ref == 'refs/heads/main'");
    expect(jobs.build?.needs).toEqual(['check', 'slow', 'browser']);
    expect(inOrder(jobs.build, ['npm ci', 'node scripts/check-report.ts', 'npm run build', 'actions/upload-pages-artifact@v5'])).toBe(true);
    expect(jobs.build?.steps.find((s) => s.uses === 'actions/upload-pages-artifact@v5')?.with).toEqual({ path: 'dist' });
    expect(jobs.deploy?.needs).toBe('build');
    expect(jobs.deploy?.environment?.name).toBe('github-pages');
    expect(doing(jobs.deploy)).toEqual(['actions/deploy-pages@v5']);
    expect(jobs.deploy?.permissions).toEqual({ pages: 'write', 'id-token': 'write' });
    for (const name of ['check', 'slow', 'browser', 'build']) expect(jobs[name]?.permissions).toBeUndefined();
  });
});
```

- [ ] **Step 3: Run the test to see it fail**

Run: `npx vitest run scripts/workflows.test.ts`
Expected: FAIL, because `.github/workflows/check-and-deploy.yml` does not exist.

- [ ] **Step 4: Write `.github/workflows/check-and-deploy.yml`**

The three check jobs run side by side, each on its own machine, so the time a push waits is the time of the slowest of them. The thinking-time check runs in the `check` job after everything else there, on a machine doing nothing else, because GitHub's runner is where the spec judges gate 8.

```yaml
# Checks every push. On main, when the checks pass and the evaluation report committed in
# evaluation/ is for this code, builds the site and deploys it to GitHub Pages.
# This workflow never commits.
name: Check and deploy

on:
  push:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: check-and-deploy-${{ github.ref }}
  # A newer push replaces an older run of the same branch, except on main, where a deploy
  # that has started is left to finish.
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

jobs:
  check:
    name: Types, lint, tests, build and thinking time
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: npm run check
      - run: npm run check:floor
      - name: Thinking time of the computer players on this runner (spec 7.5 gate 8)
        run: node eval/cli.ts timing

  slow:
    name: Long tests
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: npm run test:slow

  browser:
    name: Browser tests
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run e2e
      - name: Keep the browser-test report when something failed
        if: ${{ failure() }}
        uses: actions/upload-artifact@v7
        with:
          name: playwright-report
          path: playwright-report/
          if-no-files-found: ignore
          retention-days: 14

  build:
    name: Gate and build
    if: github.ref == 'refs/heads/main'
    needs: [check, slow, browser]
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - name: Refuse to deploy unless the committed evaluation report is for this code and passed
        run: node scripts/check-report.ts
      - run: npm run build
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist

  deploy:
    name: Deploy to GitHub Pages
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run scripts/workflows.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 6: Commit**

```bash
npm run format && npm run check
git add package.json package-lock.json scripts/workflows.test.ts .github/workflows/check-and-deploy.yml
git commit -m "Add the workflow that checks every push and deploys main past the report gate"
```

### Task 3: The evaluation and oldest-browser workflows

**Files:**
- Create: `.github/workflows/evaluate.yml`, `.github/workflows/old-browsers.yml`
- Modify: `scripts/workflows.test.ts`

**Interfaces:**
- Consumes, from plan 2: `node eval/cli.ts shard <k> <n> --out eval-results`, which runs part `k` of `n` (counted from 1) and writes `eval-results/shard-<k>-of-<n>.json`; and `node eval/cli.ts merge eval-results --compare evaluation/report.json`, which merges the parts, writes `eval-results/report.json` and `eval-results/report.md`, and exits non-zero when a gate fails or when a figure that should repeat exactly differs from the committed report.
- Consumes, from plan 4: the folder `old-browsers/` with its own `package.json` and lock file, and `old-browsers/smoke.mjs`, which is given the folder of the built site, loads it in Chromium 100 and WebKit 15.4, plays a card in each, and exits non-zero when either fails. The job that runs it has no setup-node step: `npm ci` and `smoke.mjs` run as root under the Node 16 and npm 8 of the container image, so both must work there.
- Produces: the workflows named "Evaluate the computer players" and "Oldest supported browsers". Task 9 starts and reads both.

- [ ] **Step 1: Extend the test**

In `scripts/workflows.test.ts`, `FILES` becomes `['check-and-deploy.yml', 'evaluate.yml', 'old-browsers.yml']`, and these two tests are added inside the `describe`:

```ts
  it('repeats the evaluation in twelve parts and compares it with the committed report', () => {
    const wf = load('evaluate.yml');
    expect(Object.keys(wf.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(wf.on.push).toEqual({ branches: ['main'], paths: ['src/engine/**', 'src/bots/**', 'eval/**'] });
    expect(wf.jobs.part?.strategy).toEqual({ 'fail-fast': false, matrix: { k: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] } });
    expect(inOrder(wf.jobs.part, ['npm ci', 'node eval/cli.ts shard ${{ matrix.k }} 12 --out eval-results', 'actions/upload-artifact@v7'])).toBe(true);
    expect(wf.jobs.compare?.needs).toBe('part');
    expect(inOrder(wf.jobs.compare, ['npm ci', 'actions/download-artifact@v8', 'node eval/cli.ts merge eval-results --compare evaluation/report.json'])).toBe(true);
  });

  it('loads the built app in the old engines, inside the image that still has them, only when asked', () => {
    const wf = load('old-browsers.yml');
    expect(Object.keys(wf.on)).toEqual(['workflow_dispatch']);
    expect(inOrder(wf.jobs.build, ['npm ci', 'npm run build', 'actions/upload-artifact@v7'])).toBe(true);
    expect(wf.jobs.smoke?.needs).toBe('build');
    expect(wf.jobs.smoke?.container).toBe('mcr.microsoft.com/playwright:v1.19.2-focal');
    expect(inOrder(wf.jobs.smoke, ['actions/download-artifact@v8', 'npm ci', 'node smoke.mjs ../dist'])).toBe(true);
  });
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run scripts/workflows.test.ts`
Expected: FAIL, because `.github/workflows/evaluate.yml` does not exist.

- [ ] **Step 3: Write `.github/workflows/evaluate.yml`**

Plan 2's reference run of the full evaluation took 59 minutes on a laptop's 20 threads, which is on the order of ten hours for one core. `shard` uses every core it finds (plan 2's `--threads` default), and a GitHub runner has four, so one twelfth on one runner is about a quarter of an hour at the laptop's speed. A runner's cores are slower, so expect each part to take up to about an hour; the limit of 120 minutes leaves room beyond that. It also runs when `eval/` changes, which the spec does not ask for, because a changed harness can change the figures.

```yaml
# Repeats the full evaluation of the computer players (spec 7.5) on GitHub's machines, in
# twelve parts, and compares the figures with the report committed in evaluation/.
# It never commits: the committed report is made on the developer's machine.
name: Evaluate the computer players

on:
  workflow_dispatch:
  push:
    branches: [main]
    paths:
      - 'src/engine/**'
      - 'src/bots/**'
      - 'eval/**'

permissions:
  contents: read

concurrency:
  group: evaluate-${{ github.ref }}
  cancel-in-progress: true

jobs:
  part:
    name: Part ${{ matrix.k }} of 12
    runs-on: ubuntu-latest
    timeout-minutes: 120
    strategy:
      fail-fast: false
      matrix:
        k: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: node eval/cli.ts shard ${{ matrix.k }} 12 --out eval-results
      - uses: actions/upload-artifact@v7
        with:
          name: part-${{ matrix.k }}
          path: eval-results/shard-${{ matrix.k }}-of-12.json
          if-no-files-found: error
          retention-days: 7

  compare:
    name: Merge and compare with the committed report
    needs: part
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - uses: actions/download-artifact@v8
        with:
          pattern: part-*
          path: eval-results
          merge-multiple: true
      - run: node eval/cli.ts merge eval-results --compare evaluation/report.json
      - name: Keep the merged report
        if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v7
        with:
          name: evaluation-report
          path: |
            eval-results/report.json
            eval-results/report.md
          if-no-files-found: warn
          retention-days: 30
```

- [ ] **Step 4: Write `.github/workflows/old-browsers.yml`**

Chromium 100 ships only in releases 1.19.x of the test tool, together with WebKit 15.4. Their Linux builds were made for Ubuntu 20.04 and do not run on the image of today's runner. So the check runs inside the container image of release 1.19.2, which already holds both browsers. Nothing about this job can be tried before the repository is on GitHub: Task 9 runs it for the first time and says what to do with each outcome.

```yaml
# Loads the built app, and plays a card, in Chromium 100 and WebKit 15.4 (spec 11.1 item 9).
# Those engines exist only in an old release of the test tool, so the check runs inside the
# container image of that release. Started by hand; the result is recorded in
# evaluation/old-browsers.md.
name: Oldest supported browsers

on:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    name: Build the site
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-artifact@v7
        with:
          name: site
          path: dist
          if-no-files-found: error
          retention-days: 1

  smoke:
    name: Chromium 100 and WebKit 15.4
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    container: mcr.microsoft.com/playwright:v1.19.2-focal
    env:
      PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1'
    steps:
      - uses: actions/checkout@v7
      - uses: actions/download-artifact@v8
        with:
          name: site
          path: dist
      - run: npm ci
        working-directory: old-browsers
      - run: node smoke.mjs ../dist
        working-directory: old-browsers
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run scripts/workflows.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 6: Commit**

```bash
npm run format && npm run check
git add scripts/workflows.test.ts .github/workflows/evaluate.yml .github/workflows/old-browsers.yml
git commit -m "Add the workflows that repeat the evaluation and load the oldest browsers"
```

### Task 4: Acting on GitHub as the owner, and as nobody else

**Files:**
- Create: `scripts/as-owner.ts`
- Test: `scripts/as-owner.test.ts`

**Interfaces:**
- Consumes: the programs `gh` and `git`, only through the injected `Run`.
- Produces, for Task 5: `OWNER`, the string `'buttontate'`.
- Produces, for Tasks 8 to 10: the commands `node scripts/as-owner.ts gh <arguments for gh>`, which runs one GitHub CLI command as the owner and exits with its exit code, and `node scripts/as-owner.ts git-setup`, which makes `git push` from this repository sign in as the owner and proves it.

```ts
export const OWNER = 'buttontate';

export interface Ran {
  status: number;
  stdout: string;
}
export interface RunOptions {
  /** Added to this process's environment for the one command. */
  env?: Record<string, string>;
  /** Text for the command's standard input. */
  input?: string;
  /** Let the command write straight to the terminal. Its output is then not captured. */
  show?: boolean;
}
/** Starts one program and waits for it. Injected, so that the tests need neither GitHub nor git. */
export type Run = (command: string, args: string[], options?: RunOptions) => Ran;

/** A credential helper that git runs through its own shell. */
export const GIT_HELPER: string;
/** Runs `gh <args>` as OWNER and returns its exit code. Runs nothing when the CLI has no sign-in for OWNER. */
export function ghAsOwner(args: string[], run: Run): number;
/** Makes `git push` from this repository sign in to github.com as OWNER, then proves it. Returns 0 only when proved. */
export function gitAsOwner(run: Run): number;
```

- [ ] **Step 1: Write the failing test**

```ts
// scripts/as-owner.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GIT_HELPER, OWNER, ghAsOwner, gitAsOwner, type Ran, type Run, type RunOptions } from './as-owner.ts';

interface Call {
  line: string;
  options: RunOptions | undefined;
}
/** A stand-in for the programs: answers by command line, and remembers what was run. */
function fake(answers: Record<string, Ran>) {
  const calls: Call[] = [];
  const run: Run = (command, args, options) => {
    const line = [command, ...args].join(' ');
    calls.push({ line, options });
    return answers[line] ?? { status: 0, stdout: '' };
  };
  return { run, calls };
}
const TOKEN = `gh auth token --user ${OWNER}`;
const KEY = 'credential.https://github.com.helper';

afterEach(() => vi.restoreAllMocks());

describe('acting on GitHub as the owner, and as nobody else', () => {
  it('runs nothing when the GitHub CLI has no sign-in for the owner', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { run, calls } = fake({ [TOKEN]: { status: 1, stdout: '' } });
    expect(ghAsOwner(['repo', 'create', 'x'], run)).toBe(1);
    expect(calls.map((c) => c.line)).toEqual([TOKEN]);
  });

  it('runs nothing on an empty token, which the CLI would ignore and then act as its default account', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { run, calls } = fake({ [TOKEN]: { status: 0, stdout: '\n' } });
    expect(ghAsOwner(['repo', 'create', 'x'], run)).toBe(1);
    expect(calls.map((c) => c.line)).toEqual([TOKEN]);
  });

  it("gives the owner's token to that one command, shows its output, and carries its exit code", () => {
    const { run, calls } = fake({ [TOKEN]: { status: 0, stdout: 'tok\n' }, 'gh api user': { status: 7, stdout: '' } });
    expect(ghAsOwner(['api', 'user'], run)).toBe(7);
    expect(calls).toEqual([
      { line: TOKEN, options: undefined },
      { line: 'gh api user', options: { env: { GH_TOKEN: 'tok' }, show: true } },
    ]);
  });
});

describe('git push as the owner', () => {
  const FILL = 'git credential fill';

  it('replaces every other credential helper, for github.com in this repository only, then proves the sign-in', () => {
    const said = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { run, calls } = fake({ [FILL]: { status: 0, stdout: `protocol=https\nhost=github.com\nusername=${OWNER}\npassword=s3cret\n` } });
    expect(gitAsOwner(run)).toBe(0);
    expect(calls.map((c) => c.line)).toEqual([
      `git config --local --unset-all ${KEY}`,
      `git config --local ${KEY} `,
      `git config --local --add ${KEY} ${GIT_HELPER}`,
      FILL,
    ]);
    expect(calls[3]?.options).toEqual({ input: 'protocol=https\nhost=github.com\n\n', env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0' } });
    expect(JSON.stringify(said.mock.calls)).toContain(OWNER);
    expect(JSON.stringify(said.mock.calls)).not.toContain('s3cret');
  });

  it.each([
    ['another account', { status: 0, stdout: 'username=someone-else\npassword=x\n' }],
    ['no password', { status: 0, stdout: `username=${OWNER}\npassword=\n` }],
    ['a helper that told git to stop', { status: 128, stdout: '' }],
  ])('says not to push when git answers with %s', (_name, answer) => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(gitAsOwner(fake({ [FILL]: answer }).run)).toBe(1);
    expect(JSON.stringify(said.mock.calls)).toContain('Do not push');
  });

  it('asks the GitHub CLI for the token of the owner, by name, and stops git when there is none', () => {
    expect(GIT_HELPER).toContain(`gh auth token --user ${OWNER}`);
    expect(GIT_HELPER).toContain('echo quit=true');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run scripts/as-owner.test.ts`
Expected: FAIL, because `./as-owner.ts` does not exist.

- [ ] **Step 3: Implement `scripts/as-owner.ts`**

`GIT_HELPER` is this string, character for character:

```ts
export const GIT_HELPER = `!f() { test "$1" = get || exit 0; t=$(gh auth token --user ${OWNER}) && test -n "$t" || { echo quit=true; exit 0; }; echo username=${OWNER}; echo "password=$t"; }; f`;
```

It was run on 2026-12-07 under the shell of Git for Windows, against a stand-in for `gh`. With a token, `git credential fill` answered `username=buttontate` and the token. With no sign-in, and with an empty token, git stopped with "told us to quit" and asked nobody else. git's `store` and `erase` calls did nothing.

`ghAsOwner`: ask for the token with `run('gh', ['auth', 'token', '--user', OWNER])`. When that fails or the trimmed answer is empty, print `The GitHub CLI has no sign-in for buttontate. Nothing was run. Sign in with: gh auth login` on standard error and return 1. Otherwise return the status of `run('gh', args, { env: { GH_TOKEN: token }, show: true })`. The token is never printed and is never put into the environment of this process.

`gitAsOwner`, in this order, with `KEY = 'credential.https://github.com.helper'`:

1. `git config --local --unset-all KEY`. Its failure is ignored: it fails when nothing was set.
2. `git config --local KEY ''`. An empty entry drops every helper configured for the whole machine, for github.com in this repository only.
3. `git config --local --add KEY GIT_HELPER`.
4. When 2 or 3 failed: print `Could not write the credential helper to the settings of this repository.` on standard error and return 1.
5. Ask git itself what it would now send: `git credential fill`, with the input and the environment the test pins. The answer is lines of `name=value`.
6. Return 0 and print `git push from this repository will sign in to github.com as buttontate.` only when the status is 0, `username` is exactly `OWNER` and `password` is not empty. Otherwise print `git would not sign in to github.com as buttontate (it answered with <the username, or "no account">). Do not push.` on standard error and return 1. The password is never printed.

Do not give a function here a name that begins with `use`: the lint rules for React would take it for a Hook.

The command line, which runs only when the file is the program being run: `gh` followed by at least one argument calls `ghAsOwner`; `git-setup` alone calls `gitAsOwner`; anything else prints `Usage: node scripts/as-owner.ts gh <arguments for gh>   or   node scripts/as-owner.ts git-setup` on standard error and exits 2. The process exits with the number returned. The real `Run` is `spawnSync(command, args, ...)` with no shell, so arguments reach the program exactly as given: `env` is the process's environment with `options.env` laid over it, `input` is passed on, output is read as UTF-8, and `stdio` is `'inherit'` when `show` is set and otherwise passes only standard error through. A missing status counts as 1.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run scripts/as-owner.test.ts`
Expected: PASS, 8 tests.

Run: `node scripts/as-owner.ts`
Expected: the usage line, exit code 2. Do not run the two real commands yet: they belong to Task 8.

- [ ] **Step 5: Commit**

```bash
npm run format && npm run check
git add scripts/as-owner.ts scripts/as-owner.test.ts
git commit -m "Add the tool that acts on GitHub as the owner's account and no other"
```

### Task 5: The audit of the history

**Files:**
- Create: `scripts/audit-history.ts`
- Test: `scripts/audit-history.test.ts`

**Interfaces:**
- Consumes: `OWNER` from `scripts/as-owner.ts` (Task 4).
- Produces: the command `node scripts/audit-history.ts [branch or commit]`, default `main`, which exits 0 only when every commit is by the owner and none holds anything private. Tasks 8 and 10 run it before every push.

```ts
export interface Commit {
  id: string;
  /** `name <address>` */
  author: string;
  committer: string;
  /** The message, then every line the commit added or removed. */
  text: string;
}
export interface Problem {
  /** The first seven characters of the commit's id. */
  commit: string;
  what: string;
  /** The identity or the line that was found, trimmed, at most 160 characters. */
  where: string;
}
/** Everything in `commits` that must not become public. `forbidden` holds names and addresses taken from this machine. */
export function findProblems(commits: Commit[], forbidden: string[]): Problem[];
/** The names and addresses this machine would leak: its git identities, its other GitHub CLI accounts, its home folder. */
export function machineStrings(read: (command: string, args: string[]) => string): string[];
```

- [ ] **Step 1: Write the failing test**

```ts
// scripts/audit-history.test.ts
import { describe, expect, it } from 'vitest';
import { OWNER } from './as-owner.ts';
import { findProblems, machineStrings, type Commit } from './audit-history.ts';

// Addresses and paths are put together here, so that this file itself holds none.
const at = (name: string, host: string) => `${name}@${host}`;
const ME = `${OWNER} <${at(`123+${OWNER}`, 'users.noreply.github.com')}>`;
const commit = (over: Partial<Commit> = {}): Commit => ({ id: 'abcdef0'.padEnd(40, '1'), author: ME, committer: ME, text: 'Add the engine\n+const x = 1;\n', ...over });
const whats = (commits: Commit[], forbidden: string[] = []) => findProblems(commits, forbidden).map((p) => p.what);

describe('the audit of the history before it becomes public (spec section 10)', () => {
  it('passes commits by the owner that hold nothing private', () => {
    const ordinary = [
      `Co-Authored-By: Claude Fable 5.2 <${at('noreply', 'anthropic.com')}>`,
      '+npm install yaml@2.9.1 @vitejs/plugin-react@6.3.1',
      '+      - uses: actions/checkout@v7',
      `+git clone ${at('git', 'github.com')}:someone/thing.git`,
      `+the address ends in ${at(`+${OWNER}`, 'users.noreply.github.com')}`,
      '+@media (orientation: landscape) { .table { height: 100%; } }',
    ].join('\n');
    expect(findProblems([commit(), commit({ text: ordinary })], [])).toEqual([]);
  });

  it('names a commit written or committed under any other identity', () => {
    const other = `Someone Else <${at('someone', 'example.org')}>`;
    expect(findProblems([commit({ author: other })], [])).toEqual([{ commit: 'abcdef0', what: 'written under another identity', where: other }]);
    expect(whats([commit({ committer: other })])).toEqual(['committed under another identity']);
    // The right name with any other address is still another identity.
    expect(whats([commit({ author: `${OWNER} <${at(OWNER, 'example.org')}>` })])).toEqual(['written under another identity']);
  });

  it('finds an email address in a message or in a file', () => {
    expect(whats([commit({ text: `Thanks to ${at('pat', 'example.org')}\n` })])).toEqual(['an email address']);
    expect(whats([commit({ text: `Fix\n+const to = '${at('first.last+tag', 'mail.example.co.uk')}';\n` })])).toEqual(['an email address']);
  });

  it("finds a path on somebody's machine", () => {
    const paths = [
      ['C:', 'Users', 'pat', 'notes.txt'].join('\\'),
      ['D:', 'Users', 'pat'].join('\\\\'),
      ['c:', 'Users', 'pat', 'x'].join('/'),
      ['', 'Users', 'pat', 'x'].join('/'),
      ['', 'home', 'pat', 'x'].join('/'),
      ['%LOCALAPPDATA%', 'App' + 'Data', 'Local'].join('\\'),
    ];
    for (const path of paths) expect(whats([commit({ text: `+see ${path}\n` })]), path).toEqual(["a path on somebody's machine"]);
  });

  it("finds the names and addresses taken from this machine, in any case, and never the owner's own name", () => {
    const forbidden = ['Other-Account', 'work.example', OWNER, 'ab', ''];
    expect(whats([commit({ text: '+signed in as OTHER-account\n' })], forbidden)).toEqual(['a name, address or folder taken from this machine']);
    expect(whats([commit({ text: '+mail goes through Work.Example\n' })], forbidden)).toEqual(['a name, address or folder taken from this machine']);
    expect(whats([commit({ text: `+published by ${OWNER}, a fabulous cab\n` })], forbidden)).toEqual([]);
  });

  it('collects those names from the git identities, the other GitHub CLI accounts and the home folder', () => {
    const answers: Record<string, string> = {
      'git config --global user.name': 'Pat Example\n',
      'git config --global user.email': `${at('pat', 'work.example')}\n`,
      'git config --system user.email': `${at('pat', 'gmail.com')}\n`,
      'gh auth status --json hosts --jq .hosts[][].login': `${OWNER}\nother-account\n`,
    };
    const found = machineStrings((command, args) => answers[[command, ...args].join(' ')] ?? '');
    expect(found.slice(1)).toEqual(['Pat Example', at('pat', 'work.example'), 'work.example', at('pat', 'gmail.com'), 'other-account']);
    expect(found[0]).not.toBe('');
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run scripts/audit-history.test.ts`
Expected: FAIL, because `./audit-history.ts` does not exist.

- [ ] **Step 3: Implement `scripts/audit-history.ts`**

The patterns are decisions. Use them as written:

```ts
/** The owner's name with GitHub's private address for that account. */
const IDENTITY = new RegExp(`^${OWNER} <\\d+\\+${OWNER}@users\\.noreply\\.github\\.com>$`);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const EMAILS_ALLOWED = [/^noreply@anthropic\.com$/, /^git@github\.com$/, new RegExp(`^(\\d*\\+)?${OWNER}@users\\.noreply\\.github\\.com$`)];
const MACHINE_PATH = /[A-Za-z]:[\\/]+Users[\\/]|\/Users\/[^/\s]+\/|\/home\/[^/\s]+\/|\bAppData\b/;
/** Mail hosts shared by millions: an address there is private, the host name is not. */
const PUBLIC_MAIL = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'users.noreply.github.com'];
```

`findProblems`, for each commit: an `author` that does not match `IDENTITY` is the problem `written under another identity`, and a `committer` that does not is `committed under another identity`; `where` is that identity. Then each line of `text` can add up to three problems, with the line as `where`: `an email address`, when it holds a match of `EMAIL` that no entry of `EMAILS_ALLOWED` accepts; `a path on somebody's machine`, when `MACHINE_PATH` matches; and `a name, address or folder taken from this machine`, when the line, in lower case, contains one of the `forbidden` strings in lower case. Forbidden strings are trimmed first, and one shorter than four characters, or equal to `OWNER`, is left out.

`machineStrings` returns, in this order and without repeats, blanks or `OWNER`: the home folder (`homedir()` from `node:os`); then for `--global` and then `--system`, the answers of `git config <scope> user.name` and `git config <scope> user.email`, followed by the host of that address unless it is in `PUBLIC_MAIL`; then every line of `gh auth status --json hosts --jq .hosts[][].login`. `read` returns an empty string for a command that fails.

The command line reads the history with one call, whose `%x00` marks let it be split safely:

```ts
const format = '--format=%x00%H%x00%an <%ae>%x00%cn <%ce>%x00%B';
execFileSync('git', ['log', ref, '-p', '-m', '--no-color', '--no-ext-diff', '--no-textconv', format], { encoding: 'utf8', maxBuffer: 1 << 30 });
```

Split the output at the zero characters and drop the first piece. Every four pieces after that are one commit: id, author, committer, and the message followed by the patch.

- With no problem it prints `The <n> commits of <ref> are all by buttontate. None holds an email address, a path on a machine, or any of the <m> names and addresses taken from this machine.` and exits 0.
- Otherwise it prints one line for each problem on standard error, `<commit>  <what>: <where>`, then `<count> problem(s) in the <n> commits of <ref>. Push nothing. Tell the owner what was found; do not rewrite history yourself.`, and exits 1.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run scripts/audit-history.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Audit the real history now**

Run: `node scripts/audit-history.ts`
Expected: the line that begins `The` and ends `taken from this machine.`, with a count of names of at least 1. A count of exactly 1 means only the home folder was found: check that `git config --global user.email` and `gh auth status` answer on this machine before trusting the result.

If it lists problems, stop here and tell the owner now. Do not wait for Task 8, and do not rewrite history yourself: only the owner decides that. A match that turns out not to be private is still shown to the owner. With their agreement:

- a made-up address in a test is added to `EMAILS_ALLOWED` as an exact pattern, with a comment that says why;
- a made-up path, or a word that only happens to contain one of the machine's names, is changed in the working folder so that it no longer matches, for example by building it from parts as this plan's tests do. The patterns and the forbidden names are never weakened. The audit reads the history, so a match in a commit already made stays until that commit is rewritten, and rewriting it is the owner's call.

- [ ] **Step 6: Commit**

```bash
npm run format && npm run check
git add scripts/audit-history.ts scripts/audit-history.test.ts
git commit -m "Add the audit that keeps other identities, addresses and machine paths out of the public history"
```

### Task 6: The check of the public address

**Files:**
- Create: `e2e/live.spec.ts`
- Modify: `playwright.config.ts` (plan 3 created it, plan 4 added its projects and the `OWN_PROJECT` list)

**Interfaces:**
- Consumes, from plan 3: `e2e/helpers.ts`: `watch(page, baseURL): string[]` (collects console errors, page errors and requests outside `baseURL`) and `playUntil(page, stop: Waiting, limit?)` (plays as the scripted human until the app waits for `stop`; this task uses `'over'` and `'result'`). On Home, buttons named "New game" and "Settings". In Settings, `data-testid="version"` showing `Version <x>`. On the table, a button named "Menu" that opens a dialog with a button named "Settings". The Settings dialog contains the words "simpler method" only when the computer players fell back to the rule-of-thumb player. `data-testid="game-over"` contains "win the game"; `data-testid="result-panel"` ends a hand. The address hooks `?seed=<32 hex>` and `?pace=off`.
- Consumes, from plan 4: Home shows "Ready to play offline" inside `data-testid="home-notes"` once every file is stored. The list `OWN_PROJECT` in `playwright.config.ts`, used as `testIgnore` by the `folder` and `root` projects.
- Produces: `LIVE_URL=<address> npx playwright test --project live`, which Task 9 Step 1 and Task 10 Step 2 run against `https://buttontate.github.io/pepper/`. A plain `npm run e2e` never runs it.

The address is given by the variable `LIVE_URL`, never written into the test, so the same check runs against the local preview here and against the public address later. When `LIVE_URL` is set, `live` is the only project and nothing is served from this machine.

- [ ] **Step 1: Write the test**

```ts
// e2e/live.spec.ts
// The check of the public address (spec 11.1 item 13). It runs only when LIVE_URL is set: see playwright.config.ts.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { playUntil, watch } from './helpers.ts';

/** The version this working folder would release. `npx playwright test` runs from the project's folder. */
const released = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

test('the address serves the version just released (10, 11.1 item 13)', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByTestId('version')).toHaveText(`Version ${released}`);
});

test('a whole game plays at the address, with no error and no request outside its folder (11.1 items 5 and 13)', async ({ page, baseURL }) => {
  test.setTimeout(300_000); // as plan 3's whole-game test: the real computer players' pace is measured by plan 2
  const problems = watch(page, baseURL!);
  await page.goto('./?seed=000102030405060708090a0b0c0d0e0f&pace=off');
  await page.getByRole('button', { name: 'New game' }).click();
  await playUntil(page, 'over');
  await expect(page.getByTestId('game-over')).toContainText('win the game');
  // The computer players ran in their worker, loaded from this address (spec 7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
  expect(problems).toEqual([]);
});

test('the address gets ready for offline play, then starts and plays a hand with the network off (9.2)', async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto('./?pace=off');
  await expect(page.getByTestId('home-notes')).toContainText('Ready to play offline', { timeout: 60_000 });
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await playUntil(page, 'result');
  // The computer players' worker came from the stored copy too: they did not fall back to the simpler method (7.4).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('dialog')).not.toContainText('simpler method');
});

test('the address typed without its final slash still opens the app (10)', async ({ page, baseURL }) => {
  test.skip(!new URL(baseURL!).hostname.endsWith('.github.io'), 'GitHub Pages adds the slash. The local preview server does not.');
  await page.goto(baseURL!.replace(/\/$/, ''));
  expect(page.url()).toBe(baseURL);
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
});
```

- [ ] **Step 2: Run it to see it fail, and note the default run**

Run: `npx playwright test --project live --list`
Expected: FAIL with `Error: Project(s) "live" not found. Available projects:` followed by the projects plans 3 and 4 made.

Run: `npx playwright test --list`
Expected: the last line reads `Total: 89 tests in 13 files`: the 85 tests in 12 files that plans 3 and 4 end with, and the 4 of this new file. The `folder` project still picks the file up, because it is not yet in `OWN_PROJECT`. Step 4 shows it gone.

- [ ] **Step 3: Add the `live` project to `playwright.config.ts`**

Add `/live\.spec\.ts/` to `OWN_PROJECT`, so that `folder` and `root` never pick the file up. Then add, above `defineConfig`:

```ts
/**
 * The address of a site that is already being served, for the check of the public address (e2e/live.spec.ts).
 * When it is set, nothing is served from this machine and `live` is the only project.
 */
const LIVE = process.env.LIVE_URL;
if (LIVE !== undefined && !/^https?:\/\/[^/]+\/(.+\/)?$/.test(LIVE)) {
  throw new Error(`LIVE_URL must be a whole address that ends in a slash, such as https://buttontate.github.io/pepper/. It is "${LIVE}".`);
}
// A LIVE_URL left over in a terminal must not turn `npm run e2e` into a run against another site that reports a pass.
if (LIVE !== undefined && process.env.npm_lifecycle_event === 'e2e') {
  throw new Error('LIVE_URL is set, so this run would test that address instead of this build. Clear it and run npm run e2e again.');
}
```

and make the two lists depend on it, keeping what plans 3 and 4 put in each when `LIVE` is not set:

```ts
  projects: LIVE ? [{ name: 'live', testMatch: /live\.spec\.ts/, use: { baseURL: LIVE } }] : [/* plan 3's and plan 4's projects, unchanged */],
  webServer: LIVE ? [] : [/* plan 3's two preview servers, unchanged */],
```

The `live` project inherits the shared `use` block of plan 3 (Chromium, the phone-sized viewport). The slash at the end matters: every test opens `./`, and against `https://buttontate.github.io/pepper` that would open the account's root, which is another site.

- [ ] **Step 4: The default run has not changed**

Run: `npx playwright test --list`
Expected: `Total: 85 tests in 12 files`, as at the end of plan 4 (4 tests and 1 file fewer than in Step 2), and no line that names `live.spec.ts`.

Run: `LIVE_URL=https://buttontate.github.io/pepper npx playwright test --list`
Expected: FAIL with `Error: LIVE_URL must be a whole address that ends in a slash, such as https://buttontate.github.io/pepper/. It is "https://buttontate.github.io/pepper".` Nothing is fetched from that address.

Run: `LIVE_URL=http://localhost:4317/pepper/ npm run e2e`
Expected: after the build, FAIL with `Error: LIVE_URL is set, so this run would test that address instead of this build. Clear it and run npm run e2e again.` npm sets `npm_lifecycle_event` to the name of the script it runs, which is how the config tells the two apart.

- [ ] **Step 5: Rehearse against the local build**

Build, then start the folder preview in a second terminal and leave it running for Steps 5 and 6. Start it through npm: on Windows, Git Bash would rewrite the `/pepper/` of a bare `vite preview --base /pepper/` into a file path.

```bash
npm run build
npm run preview:folder
```

Then, in the first terminal, in PowerShell:

```powershell
$env:LIVE_URL = 'http://localhost:4317/pepper/'; npx playwright test --project live; Remove-Item Env:LIVE_URL
```

or in a POSIX shell:

```bash
LIVE_URL=http://localhost:4317/pepper/ npx playwright test --project live
```

Expected: `3 passed` and `1 skipped`, within a few minutes: the whole game takes longest. The skipped one is the slash test: Vite's preview server answers the folder without its slash with "not found", where GitHub Pages redirects, so that test only means something on GitHub's host.

- [ ] **Step 6: See it catch a site that is behind (Review Focus 5)**

With the preview still running, pretend that a newer version was released:

```bash
npm pkg set version=9.9.9
LIVE_URL=http://localhost:4317/pepper/ npx playwright test --project live -g "version just released"
git checkout -- package.json
```

In PowerShell, set and clear `$env:LIVE_URL` around the second command as in Step 5.

Expected: FAIL, with `Expected: "Version 9.9.9"` and `Received:` the version that was built. After the last command, `git status --short` names neither `package.json` nor anything else outside this task's two files. Stop the preview server.

- [ ] **Step 7: Commit**

```bash
npm run format && npm run check
git add e2e/live.spec.ts playwright.config.ts
git commit -m "Add the check of the public address"
```

### Task 7: The README and the phone checklist

**Files:**
- Create: `README.md`, `docs/phone-checklist.md`
- Test: `scripts/docs.test.ts`

**Interfaces:**
- Consumes: the eight steps of spec 11.2, read from the spec file itself by the test.
- Produces: `docs/phone-checklist.md`, which Task 10 hands to the owner and fills in.

- [ ] **Step 1: Write the failing test**

```ts
// scripts/docs.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('the papers that go with a release', () => {
  it("the phone checklist carries the design's eight steps word for word (11.2)", () => {
    const spec = read('docs/superpowers/specs/2026-12-07-pepper-web-app-design.md');
    const section = spec.slice(spec.indexOf('### 11.2 Real-phone checklist'), spec.indexOf('## 12. Who decided what'));
    const steps = section.split('\n').filter((line) => /^\d\. /.test(line));
    expect(steps).toHaveLength(8);
    const checklist = read('docs/phone-checklist.md');
    for (const step of steps) expect(checklist).toContain(step);
  });

  it('the README says where the game is, how to check a change, and what stops a deploy', () => {
    const readme = read('README.md');
    for (const needed of ['https://buttontate.github.io/', 'npm run check', 'npm run e2e', 'npm run eval', 'node scripts/audit-history.ts', 'docs/phone-checklist.md']) {
      expect(readme).toContain(needed);
    }
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run scripts/docs.test.ts`
Expected: FAIL, 2 tests, because neither file exists.

- [ ] **Step 3: Write `docs/phone-checklist.md`**

````markdown
# Pepper: the real-phone check

The automated tests cannot run on a real iPhone, so the owner makes this check by hand:

- once, before the app's address is shared with anyone;
- again after any change to section 9 of the design: saving to the home screen, offline play, updates, saving a game, the phone details (notch, bounce, double-tap zoom, the back gesture) and privacy;
- and after each new major version of iOS.

It takes about ten minutes, on one iPhone or iPad and, if one is to hand, one Android phone.

The app: https://buttontate.github.io/pepper/

## The steps

1. Add the app to the home screen by following the app's own instructions. Say if any step does not match what the phone shows.
2. It opens full screen with the right icon and name.
3. Once Home shows "Ready to play offline", turn on airplane mode: the app starts from its icon and a hand can be played.
4. Close it from the app switcher in the middle of a trick and reopen it: the game is where it was left.
5. Turn the phone on its side and back: the table rearranges, nothing is cut off or scrolls, and the game is where it was.
6. Nothing sits under the notch or the home indicator; the page does not bounce or zoom on a double tap.
7. With game speed on Fast, no computer player takes noticeably more than a second.
8. When the builder says a second release is live: open the app, close it, and open it again. Settings shows the new version number and the game is still there.

Step 8 needs a second release to exist. The builder says when it is live, and which version number to look for.

## Log

One line for each phone, each time the check is made.

| Date | Phone and system version | App version | Steps that passed | What did not match |
| ---- | ------------------------ | ----------- | ----------------- | ------------------ |
````

The eight steps are those of spec 11.2. The test compares them with the spec file character by character, so if the two ever differ, the spec is right.

- [ ] **Step 4: Write `README.md`**

````markdown
# Pepper

Pepper is a bid euchre card game. This web app plays it with the house rules of the owner's table: you and a computer partner against two computer opponents, to 30 points.

**Play it:** https://buttontate.github.io/pepper/

It runs in a browser and can be saved to a phone's home screen like an app. Once it has loaded with a connection, it keeps working with none. On an iPhone or iPad, open the home-screen copy once while still online: it does not share the browser's offline copy. Nothing leaves your device: there is no account, no tracking and no server.

## The rules in brief

- 24 cards, two partnerships, six tricks a hand. The bids are 1 to 5, then little pepper and big pepper, and both peppers promise every trick.
- Two house rules are the default, and each can be switched to the official rule in Settings: the lowest bid is 3 (official: 1), and at no trump the player to the bidder's left leads (official: the bidder).
- After naming trump the bidder either brings their partner along, or plays alone: the bidder discards one card face down and the partner hands over one card of their own, then sits the hand out. Big pepper is always played alone, with no card.
- The other team may let the bidder have the bid instead of playing the hand, unless clubs were named as trump.
- Any bid can be set, not only a pepper. On a bid of 1 to 5 the other team scores a point for each trick it takes, and loses the bid's value if it plays and takes none. A pepper (7, or 14 for big pepper) must take every trick: the bidding side gains its value if it does and loses it if not, and the other team's score moves the opposite way.

Every rule, with worked scoring examples and every other decision behind the app, is in [the design](docs/superpowers/specs/2026-12-07-pepper-web-app-design.md).

## Working on it

You need Node 26 and npm.

| Command | What it does |
| --- | --- |
| `npm ci` | installs the tools |
| `npm run dev` | runs the app on this machine |
| `npm run check` | type-check, lint, format check and the quick tests, which include 10,000 hands of random play |
| `npm run test:slow` | the long tests: 300 hands played by the computer players, checked for legality |
| `npm run e2e` | builds the app and plays it in a real browser |
| `npm run check:floor` | proves the build keeps to the oldest supported browsers |
| `npm run eval` | the full evaluation of the computer players, on every core; it is long |

## How a change reaches players

GitHub Actions checks every push. A push to `main` that passes is built and deployed to GitHub Pages, on one more condition: the evaluation report in `evaluation/` must have been made from exactly the rules and computer-player code being deployed, and every gate in it must have passed.

So after any change under `src/engine/`, `src/bots/` or `eval/`, run `npm run eval` and commit the new report together with the code. Without it the push is still checked, but the site keeps its previous version, and the run says why. (A change under `eval/` alone does not stop the deploy, but GitHub's repeat of the evaluation will fail against an old report.)

To release:

1. Raise the version with `npm version patch --no-git-tag-version`, and commit.
2. Run `node scripts/audit-history.ts && git push`. The audit refuses a history that shows any identity but the owner's, an email address, or a path on somebody's machine, and then nothing is pushed.
3. If the push changed `src/engine/`, `src/bots/` or `eval/`, GitHub repeats the evaluation, which takes up to about an hour. Watch it ("Evaluate the computer players"). If it fails, the code on the site gave figures on GitHub that differ from the committed report: tell the owner, and fix it or push the previous engine back before sharing anything new.
4. After a change to anything in section 9 of the design (the home screen, offline play, updates, saving, the phone details of 9.5 or the privacy rules of 9.6), the owner repeats [the phone check](docs/phone-checklist.md).

In a fresh clone, before the first commit or push, set this repository's commit identity to the owner's (`git config user.name` and `git config user.email`, with GitHub's private no-reply address for `buttontate`), and run `node scripts/as-owner.ts git-setup`. Both settings live in one clone only.

The app's address is permanent. Home-screen copies and saved games belong to it, so the repository must never be renamed.
````

The README has no licence section. Whether the code gets a licence is the owner's choice, asked in Task 8.

The README names the address, so it is in the public repository from the first push. That is not sharing it: nobody finds a new repository until its owner points them to it. The repository's own homepage link is set only after the phone check (Task 10 Step 4).

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run scripts/docs.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Commit**

`npm run format` lines up the README's table. It does not touch `docs/`.

```bash
npm run format && npm run check
git add README.md docs/phone-checklist.md scripts/docs.test.ts
git commit -m "Add the README and the owner's phone checklist"
```

---

Tasks 8 to 10 touch GitHub. None of their commands could be tried while this plan was written, because nothing may be made public before the owner agrees. They follow GitHub's documentation as read on 2026-12-07, and each step says what a good answer looks like and what to do with a different one. Wherever these tasks say `pepper`, use the repository name the owner confirmed.

The GitHub API paths below are written without a leading slash on purpose. On Windows, Git Bash rewrites an argument that begins with a slash into a file path before the program sees it. For the same reason, start the folder preview with `npm run preview:folder` and never by typing its `vite` command into Git Bash.

### Task 8: Go public (only with the owner's yes)

**Files:**
- Modify: nothing in the working folder, unless the owner asks for another repository name or a licence (Step 1).
- Changes outside it: one new public repository on GitHub with Pages turned on; a remote named `origin`; one credential helper in this repository's own git settings.

**Interfaces:**
- Consumes: `node scripts/as-owner.ts` (Task 4), `node scripts/audit-history.ts` (Task 5), `node scripts/check-report.ts` (Task 1), and the workflows of Tasks 2 and 3.
- Produces: the public repository `buttontate/pepper`, and the first deploy to `https://buttontate.github.io/pepper/`.

- [ ] **Step 1: Ask the owner, and wait for a clear yes**

Ask in these words, filling in the figure from `evaluation/report.md`:

> Everything is built and checked. May I now create the public repository `buttontate/pepper`, push the code to it and turn on GitHub Pages? Three things to confirm:
>
> 1. **The name.** The app's address will be `https://buttontate.github.io/pepper/`. It is permanent: home-screen copies and saved games belong to it, so it cannot be changed later without breaking them.
> 2. **A licence.** With no licence file, people may read the code but not reuse it. Say if you want one added, and which.
> 3. **One setting.** To push as `buttontate`, I will add a sign-in helper to this repository's own git settings. Nothing changes for the rest of the machine.
>
> One figure from the evaluation is yours to see first: the computer partner takes a card, so that you sit the hand out, on (the reported share) of its bids.
>
> Please don't share the address until you have done the ten-minute phone check. I will hand it to you as soon as the site is up.

Do nothing below without a yes. If the owner chooses another name, replace `pepper` in `README.md` and `docs/phone-checklist.md`, commit, and use the new name in every command from here on. If the owner wants a licence, add the `LICENSE` file they name and one line about it at the end of `README.md`, and commit.

- [ ] **Step 2: Check that everything is ready**

```bash
git status --short
git branch --show-current
git remote
npm run check
npm run test:slow
npm run e2e
npm run check:floor
node scripts/check-report.ts
node scripts/audit-history.ts
```

Expected: the first and third commands print nothing, the second prints `main`, and the four npm scripts pass. `npm run check` ends with `Test Files 55 passed (55)` and `Tests 568 passed (568)`: the 541 in 50 files that plans 1 to 4 end with, and this plan's 27 in 5. A lower count means a test file has dropped out of a project's `include` list. `npm run e2e` ends with `85 passed`, the same as at the end of plan 4: the check of the public address does not run there. The gate prints `The evaluation report matches the code`, and the audit prints its line that ends `taken from this machine.` Anything else stops the release until it is fixed.

- [ ] **Step 3: Check that the CLI can act as the owner**

Run: `node scripts/as-owner.ts gh api user --jq .login`
Expected: `buttontate`.

Run: `node scripts/as-owner.ts gh api user --jq .id`, then, in Git Bash, `git log --format=%ae%n%ce | sort -u`
Expected: the second prints exactly one address, `<n>+buttontate@users.noreply.github.com`, and `<n>` is the number the first printed. The audit only checks the shape of that address. GitHub uses the number to link each commit to its account, so a wrong number would put the whole public history under another account or under none. If they differ, stop and tell the owner.

Run: `node scripts/as-owner.ts gh api --include --silent user`
Expected: response headers. The line that starts `X-Oauth-Scopes:` must list `repo` and `workflow`. Without `workflow`, GitHub refuses a push that adds workflow files. If it is missing, ask the owner to add that permission to the `buttontate` sign-in of the GitHub CLI. Do not switch the CLI's account yourself.

- [ ] **Step 4: Check that the name is free**

Run: `node scripts/as-owner.ts gh repo view buttontate/pepper`
Expected: it fails, saying that no such repository exists. If a repository is shown, stop and ask the owner.

- [ ] **Step 5: Make git push sign in as the owner**

This comes before anything is created on GitHub, so that a sign-in that cannot be fixed leaves nothing behind. It needs no remote.

Run: `node scripts/as-owner.ts git-setup`
Expected: `git push from this repository will sign in to github.com as buttontate.` Any other answer ends with `Do not push`: obey it, and go no further.

- [ ] **Step 6: Create the repository**

```bash
node scripts/as-owner.ts gh repo create buttontate/pepper --public --description "Pepper, a bid euchre card game for one player against three computer players"
git remote add origin https://github.com/buttontate/pepper.git
git remote -v
```

Expected: the CLI reports the new repository, and `git remote -v` shows `origin` twice with exactly `https://github.com/buttontate/pepper.git`. The address must begin `https://`: the sign-in helper of Step 5 only serves that kind.

- [ ] **Step 7: Turn on Pages, with GitHub Actions as its source**

Run: `node scripts/as-owner.ts gh api --method POST repos/buttontate/pepper/pages -f build_type=workflow`
Expected: a JSON answer that holds `"build_type":"workflow"`.

Run: `node scripts/as-owner.ts gh api repos/buttontate/pepper/pages --jq .html_url`
Expected: `https://buttontate.github.io/pepper/`, with or without the final slash.

If the first command answers that Pages is already on (status 409), run it again with `--method PUT`. If it refuses because the repository is still empty, go on: Step 9 comes back to it.

- [ ] **Step 8: Push**

Run: `git push --dry-run origin main`
Expected: it names `https://github.com/buttontate/pepper.git` and `[new branch]`, and sends nothing. git signs in to do this, so a wrong or missing sign-in shows here, before anything is public.

Run: `git push -u origin main`
Expected: the same, and the branch now follows `origin/main`. If GitHub refuses it for a missing `workflow` permission, see Step 3. The repository then exists but is empty, and the push can simply be repeated.

- [ ] **Step 9: Watch the first run**

Run: `node scripts/as-owner.ts gh run list --repo buttontate/pepper --limit 5`
Expected: two runs for the push, "Check and deploy" and "Evaluate the computer players". GitHub does not say whether the first push to an empty repository starts a workflow that is limited to some paths. If only "Check and deploy" is listed, start the other by hand: `node scripts/as-owner.ts gh workflow run evaluate.yml --repo buttontate/pepper`.

Run: `node scripts/as-owner.ts gh run watch <id of the Check and deploy run> --repo buttontate/pepper --exit-status`
Expected: the jobs "Types, lint, tests, build and thinking time", "Long tests", "Browser tests", "Gate and build" and "Deploy to GitHub Pages" all succeed. It takes some minutes: run it in the background if your tool limits how long a command may run. The other run, "Evaluate the computer players", takes longer and does not hold up the deploy: Task 9 Step 3 waits for it, and the address is not handed over until it has passed.

| What went wrong | What to do |
|---|---|
| "Deploy to GitHub Pages" fails saying that Pages is not enabled | Run Step 7 now, then `node scripts/as-owner.ts gh run rerun <id> --repo buttontate/pepper --failed` |
| "Gate and build" fails at the report gate | The committed report is not for this code. Run `npm run eval`, commit the report, audit, push |
| the first job fails only at its "Thinking time" step | Gate 8 fails on the machine where the spec judges it. Go back to the tuning task of plan 2. Do not change the limits |
| any other failure | It is a real failure of the code on Linux. Fix it under the plan that owns that code, audit, push |

- [ ] **Step 10: Nothing to commit**

This task changes nothing in the working folder. `git status --short` prints nothing.

### Task 9: Prove the public site

**Files:**
- Modify: `evaluation/old-browsers.md` (the record plan 4 created)

**Interfaces:**
- Consumes: the public repository and site from Task 8; the `live` project and `e2e/live.spec.ts` from Task 6; the workflows of Task 3.
- Produces: the proof of spec 11.1 item 13, and the site in a state the owner can check on a phone.

- [ ] **Step 1: The public address loads and plays (11.1 item 13)**

Run, in PowerShell:

```powershell
$env:LIVE_URL = 'https://buttontate.github.io/pepper/'; npx playwright test --project live; Remove-Item Env:LIVE_URL
```

or in a POSIX shell:

```bash
LIVE_URL=https://buttontate.github.io/pepper/ npx playwright test --project live
```

Expected: every test of `e2e/live.spec.ts` passes. For ten minutes after the deploy job ends, a failure may only mean that GitHub is still handing out the previous copy, or no copy yet: wait a minute or two and run it again. A failure ten minutes or more after the deploy is a real failure.

- [ ] **Step 2: Every commit belongs to the owner on GitHub too**

Run: `node scripts/as-owner.ts gh api "repos/buttontate/pepper/commits?per_page=100" --paginate --jq '[.[] | .author.login, .committer.login] | unique'`
Expected: `["buttontate"]`, once for each hundred commits. A `null` in the list means GitHub could not match a commit to an account. Any other name means a commit was written under another identity. Either way stop and tell the owner.

- [ ] **Step 3: The evaluation repeats on GitHub**

The push started "Evaluate the computer players", or you started it by hand in Task 8 Step 9. Its twelve parts run side by side and take up to about an hour.

Run: `node scripts/as-owner.ts gh run list --repo buttontate/pepper --workflow evaluate.yml --limit 1`
Expected, once it has finished: `completed` and `success`. That means every figure which should repeat exactly did repeat on another operating system.

If the `compare` job fails, its log names the figures that differ. A figure that differs between two machines means the engine or the computer players are not repeatable, which spec 7.4 requires. Tell the owner, and treat it as a defect under plan 2 before the address is shared.

- [ ] **Step 4: The oldest browsers (11.1 item 9)**

```bash
node scripts/as-owner.ts gh workflow run old-browsers.yml --repo buttontate/pepper
node scripts/as-owner.ts gh run list --repo buttontate/pepper --workflow old-browsers.yml --limit 1
```

Watch the run it lists with `node scripts/as-owner.ts gh run watch <id> --repo buttontate/pepper --exit-status`, as in Task 8 Step 9. Then add a line to `evaluation/old-browsers.md` for this run: the date, "GitHub runner, container image of release 1.19.2", the engines, and the result.

The evidence that spec 11.1 item 9 asks for is plan 4's local run, already recorded in that file. This run on GitHub is an extra check, on the machine the old tool was made for.

- When both engines pass, that is the result.
- When the job fails because the app failed in an old engine, that is a defect under plan 4. Fix it before the address is shared.
- When the job cannot start the browsers at all, which is a failure of the old tool on today's runner and not of the app, write down exactly what failed. Plan 4's local run stands as the evidence.
- When `npm ci` or the script fails before any browser is launched, that is a defect in `old-browsers/` under plan 4. Fix it.

```bash
git add evaluation/old-browsers.md
git commit -m "Record the run of the oldest supported browsers on GitHub"
node scripts/audit-history.ts && git push
```

- [ ] **Step 5: The checks fit the time the spec allows**

Run: `node scripts/as-owner.ts gh run view <id of the latest Check and deploy run> --repo buttontate/pepper --json jobs --jq '.jobs[] | [.name, .startedAt, .completedAt] | @tsv'`
Expected: the three check jobs, "Types, lint, tests, build and thinking time", "Long tests" and "Browser tests", each took less than about ten minutes. They run side by side, so the slowest one is what a push waits for.

If one is over, do not stretch the limit. Find its slowest step in the log, and tell the owner the timings. The usual remedy is to split that job into two that run side by side, changing `scripts/workflows.test.ts` in the same commit.

- [ ] **Step 6: Tell the owner**

Say that the site is up at its address, that it should not be shared yet, and hand over `docs/phone-checklist.md` with steps 1 to 7 to do now.

### Task 10: The owner's phone check and the second release

**Files:**
- Modify: `package.json`, `package-lock.json` (the version), `docs/phone-checklist.md` (the log)

**Interfaces:**
- Consumes: everything above.
- Produces: spec 11.1 item 12 done, and an address that may be shared.

- [ ] **Step 1: The owner does steps 1 to 7 of the checklist**

Only the owner can do this. Write each phone's result into the log of `docs/phone-checklist.md`. A step that fails is a defect under the plan that owns that behaviour: plan 4 for steps 1 to 3 and 8, plan 3 for steps 4 to 6, and plan 2 for step 7, the thinking time (spec 7.5 gate 8 is "checked by hand" on a phone). Fix it, release again as in Step 2, and have the owner repeat that step.

- [ ] **Step 2: Make the second release**

No engine or computer-player file changes, so the committed report still matches and the gate lets the deploy through.

```bash
npm version patch --no-git-tag-version
```

Expected: it prints the new version, such as `v0.1.1`, and changes `package.json` and `package-lock.json` without committing or tagging. Below, `<version>` is that number without the `v`. If Step 1 already led to a fix release, it is higher than 0.1.1.

```bash
npm run check && git add package.json package-lock.json docs/phone-checklist.md && git commit -m "Release <version>"
node scripts/audit-history.ts && git push
```

After the push, watch the run as in Task 8 Step 9, then repeat Task 9 Step 1. Its version test now expects `<version>`, read from `package.json`.

- [ ] **Step 3: The owner does step 8**

Tell the owner that the second release is live and that Settings should show `Version <version>`. They open the app, close it, and open it again. Write the result into the log.

- [ ] **Step 4: Close the release**

```bash
git add docs/phone-checklist.md && git commit -m "Record the owner's phone check"
node scripts/audit-history.ts && git push
node scripts/as-owner.ts gh repo edit buttontate/pepper --homepage https://buttontate.github.io/pepper/
```

Expected: the push deploys once more, with nothing changed for players. The repository's page now links to the game. Tell the owner that all eight steps passed and that the address may be shared.
