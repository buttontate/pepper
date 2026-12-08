// scripts/source-hash.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The folders that decide what the computer players do. The evaluation report is never inside them. */
export const SOURCE_PATHS = ['src/engine', 'src/bots'];

/**
 * One hash for the sources a committed evaluation report must match. It reads the files as they are on disk now, staged or not,
 * tracked or not (ignored files apart), and hashes git's blob id of each, which git works out after normalising line endings,
 * so Windows and Linux agree. Files named *.test.ts are left out. `cwd` is the repository; tests pass another.
 */
export function sourceHash(cwd: string = process.cwd()): string {
  const git = (args: string[], input?: string): string =>
    execFileSync('git', args, {
      cwd,
      input,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'inherit'],
    });
  const listed = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SOURCE_PATHS]).split(
    '\0',
  );
  const files = [...new Set(listed)]
    .filter((f) => f !== '' && !f.endsWith('.test.ts') && existsSync(join(cwd, f)))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (files.length === 0) throw new Error(`No source files under ${SOURCE_PATHS.join(', ')}`);
  const ids = git(['hash-object', '--stdin-paths'], files.join('\n') + '\n')
    .trim()
    .split('\n');
  if (ids.length !== files.length) throw new Error('git hash-object returned an unexpected number of ids');
  const hash = createHash('sha256');
  files.forEach((file, i) => hash.update(`${ids[i]}  ${file}\n`));
  return hash.digest('hex');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(sourceHash());
