// The deploy gate (spec section 10): refuse to deploy unless the committed evaluation report
// was made from the current engine and computer-player code and every gate passed.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { sourceHash } from './source-hash.ts';

export type Verdict = { ok: true } | { ok: false; reason: string };

const REMEDY = 'Run `npm run eval` and commit evaluation/ together with the code.';

export function checkReport(reportText: string | null, currentHash: string): Verdict {
  if (reportText === null) return { ok: false, reason: `There is no evaluation report. ${REMEDY}` };
  let parsed: unknown;
  try {
    parsed = JSON.parse(reportText);
  } catch {
    return { ok: false, reason: `The evaluation report is not valid JSON. ${REMEDY}` };
  }
  const report = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const { sourceHash: reportHash, passed, gates } = report;
  if (typeof reportHash !== 'string' || typeof passed !== 'boolean') {
    return { ok: false, reason: `The evaluation report has no usable sourceHash and passed fields. ${REMEDY}` };
  }
  const quick = typeof gates === 'object' && gates !== null ? (gates as Record<string, unknown>).quick : undefined;
  if (quick === undefined || quick === null) {
    return {
      ok: false,
      reason: `The evaluation report never measured gate 8, the speed of the computer players. ${REMEDY}`,
    };
  }
  if (reportHash !== currentHash) {
    return {
      ok: false,
      reason: `The engine or the computer players changed after the evaluation report was made (report ${reportHash.slice(0, 12)}, code ${currentHash.slice(0, 12)}). ${REMEDY}`,
    };
  }
  if (!passed) {
    return {
      ok: false,
      reason: 'The evaluation report records a failed gate. Nothing is deployed until every gate of spec 7.5 passes.',
    };
  }
  return { ok: true };
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2] ?? 'evaluation/report.json';
  let text: string | null;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    text = null;
  }
  const hash = sourceHash();
  const verdict = checkReport(text, hash);
  if (verdict.ok) {
    console.log(`The evaluation report matches the code (${hash.slice(0, 12)}) and every gate passed.`);
  } else {
    console.error(`::error file=${path}::${verdict.reason}`);
    process.exitCode = 1;
  }
}
