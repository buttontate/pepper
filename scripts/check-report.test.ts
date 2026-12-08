// scripts/check-report.test.ts
import { describe, expect, it } from 'vitest';
import { checkReport } from './check-report.ts';

const HASH = 'a'.repeat(64);
const report = (over: object = {}) => JSON.stringify({ sourceHash: HASH, passed: true, gates: { quick: {} }, ...over });

describe('the deploy gate (spec section 10)', () => {
  it('lets a report through when it was made from this code and every gate passed', () => {
    expect(checkReport(report(), HASH)).toEqual({ ok: true });
  });

  it('stops a deploy when the engine or the computer players changed after the report was made', () => {
    expect(checkReport(report(), 'b'.repeat(64))).toEqual({
      ok: false,
      reason: expect.stringMatching(
        /changed after the evaluation report was made \(report a{12}, code b{12}\).*npm run eval/,
      ),
    });
  });

  it('stops a deploy when the report records a failed gate', () => {
    expect(checkReport(report({ passed: false }), HASH)).toEqual({
      ok: false,
      reason: expect.stringContaining('failed gate'),
    });
  });

  it('stops a deploy when the report is missing, unreadable or incomplete', () => {
    const broken = [
      null,
      '',
      'not json',
      'null',
      '{}',
      JSON.stringify({ sourceHash: HASH }),
      JSON.stringify({ sourceHash: HASH, passed: 'yes' }),
    ];
    for (const text of broken) expect(checkReport(text, HASH)).toMatchObject({ ok: false });
    expect(checkReport(report({ gates: { quick: null } }), HASH)).toEqual({
      ok: false,
      reason: expect.stringContaining('gate 8'),
    });
  });
});
