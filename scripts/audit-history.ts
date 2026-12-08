// The audit that runs before every push to the public repository. It fails when any commit was made
// under another identity, or holds an email address, a path on somebody's machine, or a name, address
// or folder taken from this machine. It prints nothing private when it passes.
import { execFileSync, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { basename } from 'node:path';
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
  /** The new path of each binary file the commit added or changed: its bytes are read by `findInBytes`. */
  binaries?: string[];
  /** The `diff --git` headers of binary files whose path the audit could not read. */
  unreadable?: string[];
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
const MACHINE_PATH = /[A-Za-z]:[\\/]+Users[\\/]|\/Users\/[^/\s]+|\/home\/[^/\s]+|\bAppData\b/i;
/** Mail hosts shared by millions: an address there is private, the host name is not. */
const PUBLIC_MAIL = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'users.noreply.github.com'];
/** A file named exactly package-lock.json, at the top or in a folder. */
const LOCK_FILE = /(^|\/)package-lock\.json$/;

const TAKEN = 'a name, address or folder taken from this machine';
const shown = (line: string) => line.trim().slice(0, 160);

function hasForbiddenEmail(line: string, trailerAllowed: boolean): boolean {
  for (const found of line.matchAll(EMAIL)) {
    const address = found[0];
    if (EMAILS_ALLOWED.some((allowed) => allowed.test(address))) continue;
    if (trailerAllowed && /^noreply@anthropic\.com$/.test(address) && TRAILER.test(line.trimEnd())) continue;
    return true;
  }
  return false;
}

/** Each word as a case-insensitive whole-word pattern. A word under four characters, or the owner's name, is left out. */
function wordPatterns(words: string[]): RegExp[] {
  return words
    .map((word) => word.trim())
    .filter((word) => word.length >= 4 && word.toLowerCase() !== OWNER.toLowerCase())
    .map((word) => new RegExp(`(?<![A-Za-z0-9_])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`, 'i'));
}

/** What is wrong with one line, from the checks every line gets. */
function checkLine(line: string, emails: boolean, trailerAllowed: boolean, names: string[], words: RegExp[]): string[] {
  const found: string[] = [];
  if (emails && hasForbiddenEmail(line, trailerAllowed)) found.push('an email address');
  if (MACHINE_PATH.test(line)) found.push("a path on somebody's machine");
  const lower = line.toLowerCase();
  if (names.some((name) => lower.includes(name)) || words.some((word) => word.test(line))) found.push(TAKEN);
  return found;
}

const lowerNames = (forbidden: string[]) =>
  forbidden.map((name) => name.trim().toLowerCase()).filter((name) => name.length >= 4 && name !== OWNER.toLowerCase());

/**
 * Everything in `commits` that must not become public. `forbidden` holds names and addresses taken from this
 * machine, found anywhere in a line. `words` holds names that are found only as whole words.
 */
export function findProblems(commits: Commit[], forbidden: string[], words: string[] = []): Problem[] {
  const names = lowerNames(forbidden);
  const patterns = wordPatterns(words);
  const problems: Problem[] = [];
  for (const commit of commits) {
    const id = commit.id.slice(0, 7);
    const add = (what: string, where: string) => problems.push({ commit: id, what, where: shown(where) });
    if (!IDENTITY.test(commit.author)) add('written under another identity', commit.author);
    if (!IDENTITY.test(commit.committer)) add('committed under another identity', commit.committer);
    const check = (text: string, emails: boolean) => {
      for (const line of text.split('\n')) {
        for (const what of checkLine(line, emails, true, names, patterns)) add(what, line);
      }
    };
    check(commit.text, true);
    check(commit.lockLines ?? '', false);
    for (const header of commit.unreadable ?? []) add('a file the audit could not read', header);
  }
  return problems;
}

/** The problems in the bytes of one binary file. NUL characters are removed first, so UTF-16 text shows too. */
export function findInBytes(
  commit: string,
  path: string,
  bytes: Uint8Array,
  forbidden: string[],
  words: string[] = [],
): Problem[] {
  const names = lowerNames(forbidden);
  const patterns = wordPatterns(words);
  const text = Buffer.from(bytes).toString('latin1').replaceAll('\0', '');
  const problems: Problem[] = [];
  for (const piece of text.split(/[\r\n]/)) {
    for (const what of checkLine(piece, true, false, names, patterns)) {
      problems.push({ commit: commit.slice(0, 7), what, where: shown(`${path}: ${piece}`) });
    }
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

/** The path X of a header `a/X b/X` (git is run with --no-renames, so both sides are the same), or undefined. */
function pathOfHeader(rest: string): string | undefined {
  if (rest.startsWith('"')) return undefined;
  const length = (rest.length - 5) / 2;
  if (!Number.isInteger(length) || length < 1) return undefined;
  const path = rest.slice(2, 2 + length);
  return rest === `a/${path} b/${path}` ? path : undefined;
}

/** Splits the output of the `git log` call of the command line into commits: five pieces for each. */
export function readLog(output: string): Commit[] {
  const pieces = output.split('\0').slice(1);
  const commits: Commit[] = [];
  for (let at = 0; at + 4 < pieces.length; at += 5) {
    const [id, author, committer, message, patch] = [
      pieces[at]!,
      pieces[at + 1]!,
      pieces[at + 2]!,
      pieces[at + 3]!,
      pieces[at + 4]!,
    ];
    const messageLines = message.split('\n');
    while (messageLines.length > 0 && messageLines[messageLines.length - 1]!.trim() === '') messageLines.pop();
    let text = `${messageLines.join('\n')}\n`;
    let lockLines = '';
    const binaries: string[] = [];
    const unreadable: string[] = [];
    let inHunk = false;
    let inLock = false;
    // The file section being read: its header and whether it is binary and not a deletion.
    let header = '';
    let binary = false;
    let deleted = false;
    const endSection = () => {
      if (!binary || deleted) return;
      const path = pathOfHeader(header);
      if (path === undefined) unreadable.push(header);
      else binaries.push(path);
    };
    for (const line of patch.split('\n')) {
      if (line.startsWith('diff --git ')) {
        endSection();
        header = line.slice('diff --git '.length).trimEnd();
        binary = false;
        deleted = false;
        inHunk = false;
        inLock = LOCK_FILE.test(pathOfHeader(header) ?? '');
        text += `${line}\n`;
      } else if (line.startsWith('@@')) {
        inHunk = true;
      } else if (inHunk && (line.startsWith('+') || line.startsWith('-'))) {
        if (inLock) lockLines += `${line}\n`;
        else text += `${line}\n`;
      } else if (!inHunk) {
        if (line.startsWith('deleted file mode ')) deleted = true;
        if (line.startsWith('Binary files ') && line.endsWith(' differ')) {
          binary = true;
          if (line.endsWith(' and /dev/null differ')) deleted = true;
        }
      }
    }
    endSection();
    const commit: Commit = { id, author, committer, text };
    if (lockLines !== '') commit.lockLines = lockLines;
    if (binaries.length > 0) commit.binaries = binaries;
    if (unreadable.length > 0) commit.unreadable = unreadable;
    commits.push(commit);
  }
  return commits;
}

/** The real programs: no shell. Returns standard output whatever the exit status, and '' when the program cannot start. */
function read(command: string, args: string[]): { stdout: string; missing: boolean } {
  const done = spawnSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const error = done.error as NodeJS.ErrnoException | undefined;
  return { stdout: error ? '' : (done.stdout ?? ''), missing: error?.code === 'ENOENT' };
}

/** Runs git with its error output thrown away, and returns its standard output. Throws when git fails. */
function git(args: string[]): Buffer {
  return execFileSync('git', args, { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] });
}

if (import.meta.main) {
  const ref = process.argv[2] ?? 'HEAD';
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
    git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]);
  } catch {
    fail(
      `Usage: node scripts/audit-history.ts [branch or commit]. ${ref} is not a commit of this repository. Push nothing.`,
    );
  }
  if (process.exitCode !== 1) {
    try {
      log = git([
        '-c',
        'core.quotePath=false',
        'log',
        '-p',
        '--root',
        '--diff-merges=separate',
        '--no-relative',
        '--no-renames',
        '--no-color',
        '--no-ext-diff',
        '--no-textconv',
        '--format=%x00%H%x00%an <%ae>%x00%cn <%ce>%x00%B%x00',
        '--end-of-options',
        ref,
        '--',
      ]).toString('utf8');
    } catch {
      fail(`The history of ${ref} could not be read. Push nothing.`);
    }
  }
  if (process.exitCode !== 1) {
    const forbidden = machineStrings(ask);
    const words = [basename(homedir())];
    const seen = accounts as { stdout: string; missing: boolean } | undefined;
    const count = seen ? seen.stdout.split(/\r?\n/).filter((line) => line.trim() !== '').length : 0;
    const commits = readLog(log);
    if (commits.length === 0 || log.split('\0').length !== 1 + 5 * commits.length) {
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
      const problems = findProblems(commits, forbidden, words);
      const done = new Set<string>();
      for (const commit of commits) {
        for (const path of commit.binaries ?? []) {
          if (done.has(`${commit.id}:${path}`)) continue;
          done.add(`${commit.id}:${path}`);
          try {
            problems.push(
              ...findInBytes(commit.id, path, git(['cat-file', 'blob', `${commit.id}:${path}`]), forbidden, words),
            );
          } catch {
            problems.push({
              commit: commit.id.slice(0, 7),
              what: 'a file the audit could not read',
              where: shown(path),
            });
          }
        }
      }
      const total = new Set(commits.map((commit) => commit.id)).size;
      if (problems.length === 0) {
        console.log(
          `The ${total} commits of ${ref} are all by ${OWNER}. None holds an email address, a path on a machine, or any of the ${forbidden.length} names and addresses taken from this machine.`,
        );
      } else {
        for (const p of problems) console.error(`${p.commit}  ${p.what}: ${p.where}`);
        fail(
          `${problems.length} problem(s) in the ${total} commits of ${ref}. Push nothing. Tell the owner what was found; do not rewrite history yourself.`,
        );
      }
    }
  }
}
