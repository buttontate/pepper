// eval/sourceHash.test.ts
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SOURCE_PATHS, sourceHash } from '../scripts/source-hash.ts';

const dir = mkdtempSync(join(tmpdir(), 'pepper-hash-'));
const write = (file: string, text: string): void => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), text);
};
execFileSync('git', ['init', '-q'], { cwd: dir });
write('.gitattributes', '* text=auto eol=lf\n');
write('src/engine/a.ts', 'export const a = 1;\nexport const b = 2;\n');
write('src/bots/index.ts', 'export const c = 3;\n');
write('src/bots/b.test.ts', 'test 1\n');
write('src/app/c.ts', 'export const d = 4;\n');
write('evaluation/report.json', '{}\n');
execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' }); // staged: from here on git's index holds these contents
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the source hash', () => {
  const first = sourceHash(dir);

  it('covers the engine and the computer players, and is 64 hex characters', () => {
    expect(SOURCE_PATHS).toEqual(['src/engine', 'src/bots']);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(sourceHash(dir)).toBe(first);
  });

  it('is the same whether the files on disk end their lines the Windows way or the Linux way', () => {
    write('src/engine/a.ts', 'export const a = 1;\r\nexport const b = 2;\r\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('ignores tests, the report and everything outside the two folders', () => {
    write('src/bots/b.test.ts', 'test 2\n');
    write('src/bots/new.test.ts', 'test 3\n');
    write('src/app/c.ts', 'export const d = 5;\n');
    write('evaluation/report.json', '{"passed":true}\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('reads the files as they are on disk, not as they were staged: an edit that is not staged changes it', () => {
    write('src/bots/index.ts', 'export const c = 3;\n// temporary\n');
    expect(sourceHash(dir)).not.toBe(first);
    write('src/bots/index.ts', 'export const c = 3;\n');
    expect(sourceHash(dir)).toBe(first);
  });

  it('sees a new file that git does not track yet, and a tracked file deleted from disk', () => {
    write('src/bots/extra.ts', 'export const e = 5;\n');
    expect(sourceHash(dir)).not.toBe(first);
    rmSync(join(dir, 'src/bots/extra.ts'));
    expect(sourceHash(dir)).toBe(first);
    rmSync(join(dir, 'src/engine/a.ts'));
    expect(sourceHash(dir)).not.toBe(first);
  });
});
