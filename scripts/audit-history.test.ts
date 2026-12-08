// scripts/audit-history.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OWNER } from './as-owner.ts';
import { findProblems, machineStrings, readLog, type Commit } from './audit-history.ts';

// Addresses and paths are put together here, so that this file itself holds none.
const at = (name: string, host: string) => `${name}@${host}`;
const ME = `${OWNER} <${at(`123+${OWNER}`, 'users.noreply.github.com')}>`;
const commit = (over: Partial<Commit> = {}): Commit => ({
  id: 'abcdef0'.padEnd(40, '1'),
  author: ME,
  committer: ME,
  text: 'Add the engine\n+const x = 1;\n',
  ...over,
});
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
    // The audit's own files must pass the audit.
    for (const file of ['./audit-history.ts', './audit-history.test.ts']) {
      const added = readFileSync(new URL(file, import.meta.url), 'utf8')
        .split(/\r?\n/)
        .map((line) => `+${line}`)
        .join('\n');
      expect(findProblems([commit({ text: added })], []), file).toEqual([]);
    }
  });

  it('names a commit written or committed under any other identity', () => {
    const other = `Someone Else <${at('someone', 'example.org')}>`;
    expect(findProblems([commit({ author: other })], [])).toEqual([
      { commit: 'abcdef0', what: 'written under another identity', where: other },
    ]);
    expect(whats([commit({ committer: other })])).toEqual(['committed under another identity']);
    // The right name with any other address is still another identity.
    expect(whats([commit({ author: `${OWNER} <${at(OWNER, 'example.org')}>` })])).toEqual([
      'written under another identity',
    ]);
  });

  it('finds an email address in a message or in a file', () => {
    expect(whats([commit({ text: `Thanks to ${at('pat', 'example.org')}\n` })])).toEqual(['an email address']);
    expect(whats([commit({ text: `Fix\n+const to = '${at('first.last+tag', 'mail.example.co.uk')}';\n` })])).toEqual([
      'an email address',
    ]);
    // The tool's own address is allowed only on its trailer line.
    expect(whats([commit({ text: `+mail ${at('noreply', 'anthropic.com')}\n` })])).toEqual(['an email address']);
    // A lock file is checked for paths and this machine's names, not for addresses (ruling F4).
    expect(findProblems([commit({ lockLines: `+  "author": "${at('i', 'example.org')}"\n` })], [])).toEqual([]);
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
    for (const path of paths)
      expect(whats([commit({ text: `+see ${path}\n` })]), path).toEqual(["a path on somebody's machine"]);
    expect(whats([commit({ lockLines: `+see ${paths[0]}\n` })])).toEqual(["a path on somebody's machine"]);
  });

  it("finds the names and addresses taken from this machine, in any case, and never the owner's own name", () => {
    const forbidden = ['Other-Account', 'work.example', OWNER, 'ab', ''];
    expect(whats([commit({ text: '+signed in as OTHER-account\n' })], forbidden)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
    expect(whats([commit({ text: '+mail goes through Work.Example\n' })], forbidden)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
    expect(whats([commit({ text: `+published by ${OWNER}, a fabulous cab\n` })], forbidden)).toEqual([]);
    expect(whats([commit({ lockLines: '+signed in as OTHER-account\n' })], forbidden)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
  });

  it('collects those names from the git identities, the other GitHub CLI accounts and the home folder', () => {
    const answers: Record<string, string> = {
      'git config --global user.name': 'Pat Example\n',
      'git config --global user.email': `${at('pat', 'work.example')}\n`,
      'git config --system user.email': `${at('pat', 'gmail.com')}\n`,
      'gh auth status --json hosts --jq .hosts[][].login': `${OWNER}\nother-account\n`,
    };
    const found = machineStrings((command, args) => answers[[command, ...args].join(' ')] ?? '');
    expect(found.slice(1)).toEqual([
      'Pat Example',
      at('pat', 'work.example'),
      'work.example',
      at('pat', 'gmail.com'),
      'other-account',
    ]);
    expect(found[0]).not.toBe('');
  });

  it('reads each commit from git log: the message whole, then only the lines a patch added or removed, with lock files apart', () => {
    const message = ['Add the thing', '', '- a bullet', ''].join('\n');
    const patch =
      [
        'diff --git a/src/a.ts b/src/a.ts',
        'index 1111111..2222222 100644',
        '--- a/src/a.ts',
        '+++ b/src/a.ts',
        '@@ -1,3 +1,3 @@',
        ' context',
        '-old',
        '+new',
        '--- not a header',
        '\\ No newline at end of file',
        'diff --git a/package-lock.json b/package-lock.json',
        'index 3333333..4444444 100644',
        '--- a/package-lock.json',
        '+++ b/package-lock.json',
        '@@ -5 +5 @@',
        '+  "lock": 1',
      ].join('\n') + '\n';
    const first = 'a'.repeat(40);
    const second = 'b'.repeat(40);
    const output = ['', first, ME, ME, message + '\n' + patch, second, ME, ME, 'Second\n'].join('\0');
    const commits = readLog(output);
    expect(commits.map((c) => [c.id, c.author, c.committer])).toEqual([
      [first, ME, ME],
      [second, ME, ME],
    ]);
    expect(commits[0]?.text).toBe('Add the thing\n\n- a bullet\n-old\n+new\n--- not a header\n');
    expect(commits[0]?.lockLines).toBe('+  "lock": 1\n');
    expect(commits[1]?.text).toBe('Second\n');
    expect(commits[1]?.lockLines).toBeUndefined();
  });
});
