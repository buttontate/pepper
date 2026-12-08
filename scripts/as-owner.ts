// Acts on GitHub as the owner's account and no other. The GitHub CLI on this machine holds more than
// one account, so every `gh` command and every `git push` from this repository is tied to OWNER here,
// and fails closed when that account has no sign-in.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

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
export const GIT_HELPER = `!f() { test "$1" = get || exit 0; t=$(gh auth token --user ${OWNER}) && test -n "$t" || { echo quit=true; exit 0; }; echo username=${OWNER}; echo "password=$t"; }; f`;

const KEY = 'credential.https://github.com.helper';

/** Runs `gh <args>` as OWNER and returns its exit code. Runs nothing when the CLI has no sign-in for OWNER. */
export function ghAsOwner(args: string[], run: Run): number {
  const asked = run('gh', ['auth', 'token', '--user', OWNER]);
  const token = asked.stdout.trim();
  if (asked.status !== 0 || token === '') {
    console.error(`The GitHub CLI has no sign-in for ${OWNER}. Nothing was run. Sign in with: gh auth login`);
    return 1;
  }
  return run('gh', args, { env: { GH_TOKEN: token }, show: true }).status;
}

/** Makes `git push` from this repository sign in to github.com as OWNER, then proves it. Returns 0 only when proved. */
export function gitAsOwner(run: Run): number {
  run('git', ['config', '--local', '--unset-all', KEY]);
  const cleared = run('git', ['config', '--local', KEY, '']);
  const added = run('git', ['config', '--local', '--add', KEY, GIT_HELPER]);
  if (cleared.status !== 0 || added.status !== 0) {
    console.error('Could not write the credential helper to the settings of this repository.');
    return 1;
  }
  const filled = run('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0' },
  });
  const answer = new Map<string, string>();
  for (const line of filled.stdout.split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at > 0) answer.set(line.slice(0, at), line.slice(at + 1));
  }
  const username = answer.get('username');
  if (filled.status === 0 && username === OWNER && (answer.get('password') ?? '') !== '') {
    console.log(`git push from this repository will sign in to github.com as ${OWNER}.`);
    return 0;
  }
  console.error(
    `git would not sign in to github.com as ${OWNER} (it answered with ${username ?? 'no account'}). Do not push.`,
  );
  return 1;
}

/** The real programs: no shell, so arguments reach them exactly as given. */
const realRun: Run = (command, args, options = {}) => {
  const done = spawnSync(command, args, {
    env: { ...process.env, ...options.env },
    input: options.input,
    encoding: 'utf8',
    stdio: options.show ? 'inherit' : [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'],
  });
  return { status: done.status ?? 1, stdout: done.stdout ?? '' };
};

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [verb, ...rest] = process.argv.slice(2);
  if (verb === 'gh' && rest.length > 0) process.exitCode = ghAsOwner(rest, realRun);
  else if (verb === 'git-setup' && rest.length === 0) process.exitCode = gitAsOwner(realRun);
  else {
    console.error('Usage: node scripts/as-owner.ts gh <arguments for gh>   or   node scripts/as-owner.ts git-setup');
    process.exitCode = 2;
  }
}
