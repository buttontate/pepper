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
    const { run, calls } = fake({
      [FILL]: { status: 0, stdout: `protocol=https\nhost=github.com\nusername=${OWNER}\npassword=s3cret\n` },
    });
    expect(gitAsOwner(run)).toBe(0);
    expect(calls.map((c) => c.line)).toEqual([
      `git config --local --unset-all ${KEY}`,
      `git config --local ${KEY} `,
      `git config --local --add ${KEY} ${GIT_HELPER}`,
      FILL,
    ]);
    expect(calls[3]?.options).toEqual({
      input: 'protocol=https\nhost=github.com\n\n',
      env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0' },
    });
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
