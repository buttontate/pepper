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
    for (const needed of [
      'https://buttontate.github.io/',
      'npm run check',
      'npm run e2e',
      'npm run eval',
      'node scripts/audit-history.ts',
      'docs/phone-checklist.md',
      'evaluation report',
    ]) {
      expect(readme).toContain(needed);
    }
  });
});
