import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../src/bots/', import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, DIR), 'utf8');
const files = readdirSync(DIR).filter((f) => f.endsWith('.ts'));
/** The files that ship: everything but the tests and their data. */
const shipped = files.filter((f) => !f.endsWith('.test.ts') && f !== 'testkit.ts');
const code = (file: string): string[] =>
  read(file)
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\/?\*)/.test(line));

describe('src/bots stands alone (7.2, 8.1)', () => {
  it('imports nothing but the engine index and its own folder; a test may also import vitest and the engine testkit', () => {
    expect(shipped).toHaveLength(11);
    for (const file of files) {
      const allowed = ['../engine/index.ts', ...(shipped.includes(file) ? [] : ['vitest', '../engine/testkit.ts'])];
      const others = [...read(file).matchAll(/from '([^']+)'/g)]
        .map((m) => m[1]!)
        .filter((path) => !allowed.includes(path) && !/^\.\/[A-Za-z.]+\.ts$/.test(path));
      expect(others, file).toEqual([]);
    }
  });

  it('uses nothing of the browser or of Node, no randomness of its own, and no clock but the one default in simulation.ts', () => {
    const banned =
      /Math\.random|Date\.now|new Date|setTimeout|setInterval|window\.|document\.|globalThis|localStorage|sessionStorage|fetch\(|require\(|import\(|process\.(env|argv|hrtime)|node:/;
    for (const file of shipped)
      expect(
        code(file).filter((line) => banned.test(line)),
        file,
      ).toEqual([]);
    expect(shipped.filter((file) => code(file).some((line) => line.includes('performance')))).toEqual([
      'simulation.ts',
    ]);
    expect(code('simulation.ts').filter((line) => line.includes('performance'))).toHaveLength(1);
  });
});
