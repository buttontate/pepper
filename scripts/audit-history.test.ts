// scripts/audit-history.test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OWNER } from './as-owner.ts';
import { findInBytes, findProblems, machineStrings, readLog, type Commit } from './audit-history.ts';

// Addresses and paths are put together here, so that this file itself holds none.
const at = (name: string, host: string) => `${name}@${host}`;
const BS = String.fromCharCode(92);
/** A quoted file name, as git writes one with a special character in it. */
const odd = `"a/we${BS}tird.bin" "b/we${BS}tird.bin"`;
const ME = `${OWNER} <${at(`123+${OWNER}`, 'users.noreply.github.com')}>`;
const commit = (over: Partial<Commit> = {}): Commit => ({
  id: 'abcdef0'.padEnd(40, '1'),
  author: ME,
  committer: ME,
  text: 'Add the engine\n+const x = 1;\n',
  ...over,
});
const whats = (commits: Commit[], forbidden: string[] = [], words: string[] = []) =>
  findProblems(commits, forbidden, words).map((p) => p.what);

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
    // Lower case, the Git Bash form at the end of a line, and the WSL form.
    const more = [
      ['c:', 'users', 'pat', 'x'].join('/'),
      ['', 'c', 'Users', 'pat'].join('/'),
      ['', 'mnt', 'c', 'Users', 'pat'].join('/'),
    ];
    for (const path of more)
      expect(whats([commit({ text: `+see ${path}\n` })]), path).toEqual(["a path on somebody's machine"]);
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
    // A file or folder name in a patch header is checked too.
    expect(whats([commit({ text: 'diff --git a/other-account/x b/other-account/x\n' })], forbidden)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
    // A word is matched whole, in any case. Words of under four letters and the owner's name are left out.
    const words = ['Robin', 'ab', OWNER];
    expect(whats([commit({ text: '+signed robin\n' })], [], words)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
    expect(whats([commit({ text: '+robinson, a_robin\n' })], [], words)).toEqual([]);
    expect(whats([commit({ text: `+${OWNER} about\n` })], [], words)).toEqual([]);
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
    // The message holds a line that looks like a file header, then an address: both stay in the message.
    const message = [
      'Add the thing',
      '',
      '- a bullet',
      'diff --git a/x b/package-lock.json',
      `Mail ${at('pat', 'example.org')}`,
      '',
    ].join('\n');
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
        `${BS} No newline at end of file`,
        'diff --git a/package-lock.json b/package-lock.json',
        'index 3333333..4444444 100644',
        '--- a/package-lock.json',
        '+++ b/package-lock.json',
        '@@ -5 +5 @@',
        '+  "lock": 1',
        'diff --git a/my-package-lock.json b/my-package-lock.json',
        'index 3333333..4444444 100644',
        '--- a/my-package-lock.json',
        '+++ b/my-package-lock.json',
        '@@ -1 +1 @@',
        '+mine',
        'diff --git a/img.png b/img.png',
        'index 5555555..6666666 100644',
        'Binary files a/img.png and b/img.png differ',
        'diff --git a/old.png b/old.png',
        'deleted file mode 100644',
        'index 5555555..0000000',
        'Binary files a/old.png and /dev/null differ',
        `diff --git ${odd}`,
        'new file mode 100644',
        `Binary files /dev/null and "b/we${BS}tird.bin" differ`,
      ].join('\n') + '\n';
    const first = 'a'.repeat(40);
    const second = 'b'.repeat(40);
    const output = ['', first, ME, ME, message, patch, second, ME, ME, 'Second\n', ''].join('\0');
    const commits = readLog(output);
    expect(commits.map((c) => [c.id, c.author, c.committer])).toEqual([
      [first, ME, ME],
      [second, ME, ME],
    ]);
    expect(commits[0]?.text).toBe(
      [
        'Add the thing',
        '',
        '- a bullet',
        'diff --git a/x b/package-lock.json',
        `Mail ${at('pat', 'example.org')}`,
        'diff --git a/src/a.ts b/src/a.ts',
        '-old',
        '+new',
        '--- not a header',
        'diff --git a/package-lock.json b/package-lock.json',
        'diff --git a/my-package-lock.json b/my-package-lock.json',
        '+mine',
        'diff --git a/img.png b/img.png',
        'diff --git a/old.png b/old.png',
        `diff --git ${odd}`,
        '',
      ].join('\n'),
    );
    expect(commits[0]?.lockLines).toBe('+  "lock": 1\n');
    expect(commits[0]?.binaries).toEqual(['img.png']);
    expect(commits[0]?.unreadable).toEqual([odd]);
    expect(whats([commits[0]!])).toEqual(['an email address', 'a file the audit could not read']);
    expect(commits[1]?.text).toBe('Second\n');
    expect(commits[1]?.lockLines).toBeUndefined();
    expect(commits[1]?.binaries).toBeUndefined();
  });

  it('reads the bytes of a binary file as text, with the NUL characters removed', () => {
    const noise = Buffer.from([0, 1, 2, 255, 254, 0, 7, 0]);
    const line = (text: string) => Buffer.from(`${text}\n`, 'latin1');
    const bytes = Buffer.concat([
      noise,
      line(`mail ${at('pat', 'example.org')}`),
      noise,
      line(`see ${['C:', 'Users', 'pat'].join(BS)}`),
      Buffer.from(`${at('lee', 'example.org')}\r`, 'utf16le'),
      line(`Co-Authored-By: Claude X <${at('noreply', 'anthropic.com')}>`),
    ]);
    const found = findInBytes('abcdef0'.padEnd(40, '1'), 'img.png', bytes, []);
    expect(found.map((p) => p.what)).toEqual([
      'an email address',
      "a path on somebody's machine",
      'an email address',
      'an email address',
    ]);
    expect(found.every((p) => p.commit === 'abcdef0' && p.where.startsWith('img.png: '))).toBe(true);
    expect(findInBytes('abcdef0', 'a.ico', Buffer.concat([noise, line('plain ' + 'text'), noise]), [])).toEqual([]);
    const named = Buffer.concat([noise, line('the Other-Account and robin'), noise]);
    expect(findInBytes('abcdef0', 'a.ico', named, ['other-account'], ['Robin']).map((p) => p.what)).toEqual([
      'a name, address or folder taken from this machine',
    ]);
  });
});
