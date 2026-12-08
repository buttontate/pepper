// The audit that runs before every push to the public repository. It fails when any commit was made
// under another identity, or holds an email address, a path on somebody's machine, or a name, address
// or folder taken from this machine. It prints nothing private when it passes.
import { execFileSync, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { OWNER } from './as-owner.ts';

export interface Commit {
  id: string;
  /** `name <address>` */
  author: string;
  committer: string;
  /** The message, then every line the commit added or removed. */
  text: string;
  /** Lines added or removed in files named package-lock.json (ruling F4): checked for paths and this machine's names, not for email addresses. */
  lockLines?: string;
}
export interface Problem {
  /** The first seven characters of the commit's id. */
  commit: string;
  what: string;
  /** The identity or the line that was found, trimmed, at most 160 characters. */
  where: string;
}

/** The owner's name with GitHub's private address for that account. */
const IDENTITY = new RegExp(`^${OWNER} <\\d+\\+${OWNER}@users\\.noreply\\.github\\.com>$`);
// Only ever used with `line.match(EMAIL)` or `line.matchAll(EMAIL)`: its /g flag keeps state in `.test()` and `.exec()`.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const EMAILS_ALLOWED = [/^git@github\.com$/, new RegExp(`^(\\d*\\+)?${OWNER}@users\\.noreply\\.github\\.com$`)];
/** The one line where the tool's own address may appear: its trailer in a commit message. */
const TRAILER = /^Co-Authored-By: Claude [^<]+ <noreply@anthropic\.com>$/;
const MACHINE_PATH = /[A-Za-z]:[\\/]+Users[\\/]|\/Users\/[^/\s]+\/|\/home\/[^/\s]+\/|\bAppData\b/;
/** Mail hosts shared by millions: an address there is private, the host name is not. */
const PUBLIC_MAIL = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'users.noreply.github.com'];

const shown = (line: string) => line.trim().slice(0, 160);

function hasForbiddenEmail(line: string): boolean {
  for (const found of line.matchAll(EMAIL)) {
    const address = found[0];
    if (EMAILS_ALLOWED.some((allowed) => allowed.test(address))) continue;
    if (/^noreply@anthropic\.com$/.test(address) && TRAILER.test(line.trimEnd())) continue;
    return true;
  }
  return false;
}

/** Everything in `commits` that must not become public. `forbidden` holds names and addresses taken from this machine. */
export function findProblems(commits: Commit[], forbidden: string[]): Problem[] {
  const names = forbidden
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length >= 4 && name !== OWNER.toLowerCase());
  const problems: Problem[] = [];
  for (const commit of commits) {
    const id = commit.id.slice(0, 7);
    const add = (what: string, where: string) => problems.push({ commit: id, what, where: shown(where) });
    if (!IDENTITY.test(commit.author)) add('written under another identity', commit.author);
    if (!IDENTITY.test(commit.committer)) add('committed under another identity', commit.committer);
    const check = (text: string, emails: boolean) => {
      for (const line of text.split('\n')) {
        if (emails && hasForbiddenEmail(line)) add('an email address', line);
        if (MACHINE_PATH.test(line)) add("a path on somebody's machine", line);
        const lower = line.toLowerCase();
        if (names.some((name) => lower.includes(name))) add('a name, address or folder taken from this machine', line);
      }
    };
    check(commit.text, true);
    check(commit.lockLines ?? '', false);
  }
  return problems;
}

/** The names and addresses this machine would leak: its git identities, its other GitHub CLI accounts, its home folder. */
export function machineStrings(read: (command: string, args: string[]) => string): string[] {
  const found: string[] = [];
  const add = (value: string) => {
    const name = value.trim();
    if (name !== '' && name.toLowerCase() !== OWNER.toLowerCase() && !found.includes(name)) found.push(name);
  };
  const lines = (command: string, args: string[]) => read(command, args).split(/\r?\n/);
  add(homedir());
  for (const scope of ['--global', '--system']) {
    for (const line of lines('git', ['config', scope, 'user.name'])) add(line);
    for (const line of lines('git', ['config', scope, 'user.email'])) {
      add(line);
      const host = line.trim().split('@')[1]?.trim().toLowerCase();
      if (host && !PUBLIC_MAIL.includes(host)) add(host);
    }
  }
  for (const line of lines('gh', ['auth', 'status', '--json', 'hosts', '--jq', '.hosts[][].login'])) add(line);
  return found;
}

/** Splits the output of the `git log` call of the command line into commits. */
export function readLog(output: string): Commit[] {
  const pieces = output.split('\0').slice(1);
  const commits: Commit[] = [];
  for (let at = 0; at + 3 < pieces.length; at += 4) {
    const [id, author, committer, rest] = [pieces[at]!, pieces[at + 1]!, pieces[at + 2]!, pieces[at + 3]!];
    const lines = rest.split('\n');
    const first = lines.findIndex((line) => line.startsWith('diff --git '));
    const messageLines = first < 0 ? lines : lines.slice(0, first);
    while (messageLines.length > 0 && messageLines[messageLines.length - 1]!.trim() === '') messageLines.pop();
    let text = `${messageLines.join('\n')}\n`;
    let lockLines = '';
    let inHunk = false;
    let inLock = false;
    for (const line of first < 0 ? [] : lines.slice(first)) {
      if (line.startsWith('diff --git ')) {
        inHunk = false;
        inLock = line.trimEnd().endsWith('package-lock.json');
      } else if (line.startsWith('@@')) {
        inHunk = true;
      } else if (inHunk && (line.startsWith('+') || line.startsWith('-'))) {
        if (inLock) lockLines += `${line}\n`;
        else text += `${line}\n`;
      }
    }
    commits.push(lockLines === '' ? { id, author, committer, text } : { id, author, committer, text, lockLines });
  }
  return commits;
}

/** The real programs: no shell. Returns standard output whatever the exit status, and '' when the program cannot start. */
function read(command: string, args: string[]): { stdout: string; missing: boolean } {
  const done = spawnSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const error = done.error as NodeJS.ErrnoException | undefined;
  return { stdout: error ? '' : (done.stdout ?? ''), missing: error?.code === 'ENOENT' };
}

if (import.meta.main) {
  const ref = process.argv[2] ?? 'main';
  const fail = (message: string) => {
    console.error(message);
    process.exitCode = 1;
  };
  let accounts: { stdout: string; missing: boolean } | undefined;
  const ask = (command: string, args: string[]) => {
    const answer = read(command, args);
    if (command === 'gh') accounts = answer;
    return answer.stdout;
  };
  let log = '';
  try {
    if (ref.startsWith('-')) throw new Error('not a ref');
    log = execFileSync(
      'git',
      [
        'log',
        ref,
        '-p',
        '-m',
        '--no-color',
        '--no-ext-diff',
        '--no-textconv',
        '--format=%x00%H%x00%an <%ae>%x00%cn <%ce>%x00%B',
      ],
      { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] },
    );
  } catch {
    fail(`The history of ${ref} could not be read. Push nothing.`);
  }
  if (process.exitCode !== 1) {
    const forbidden = machineStrings(ask);
    const seen = accounts as { stdout: string; missing: boolean } | undefined;
    const count = seen ? seen.stdout.split(/\r?\n/).filter((line) => line.trim() !== '').length : 0;
    const commits = readLog(log);
    if (commits.length === 0 || log.split('\0').length !== 1 + 4 * commits.length) {
      fail(`The history of ${ref} could not be read whole. Push nothing.`);
    } else if (seen?.missing) {
      console.log('The GitHub CLI is not installed here: no accounts read.');
    } else if (count === 0) {
      fail(
        "The GitHub CLI answered nothing usable, so the audit cannot see this machine's other accounts. Push nothing.",
      );
    } else {
      console.log(`Read ${count} account(s) from the GitHub CLI.`);
    }
    if (process.exitCode !== 1) {
      const problems = findProblems(commits, forbidden);
      if (problems.length === 0) {
        console.log(
          `The ${commits.length} commits of ${ref} are all by ${OWNER}. None holds an email address, a path on a machine, or any of the ${forbidden.length} names and addresses taken from this machine.`,
        );
      } else {
        for (const p of problems) console.error(`${p.commit}  ${p.what}: ${p.where}`);
        fail(
          `${problems.length} problem(s) in the ${commits.length} commits of ${ref}. Push nothing. Tell the owner what was found; do not rewrite history yourself.`,
        );
      }
    }
  }
}
