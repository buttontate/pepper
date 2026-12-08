import { applyAction, decisionSeed, newGame, viewFor, type Phase, type SeatView } from '../../src/engine/index.ts';
import { decide } from '../../src/bots/index.ts';
import { ruleOfThumb } from '../../src/bots/ruleOfThumb.ts';
import { gateSeed } from '../seeds.ts';
import { COMBOS } from './search.ts';

/** How many positions of each kind of decision gate 8 times. 400 in all. */
export const QUOTAS: Partial<Record<Phase, number>> = {
  bidding: 80,
  trump: 40,
  partner: 40,
  discard: 30,
  handover: 10,
  opinion: 40,
  decision: 40,
  play: 120,
};
/** The most positions of one kind taken from one game. */
const PER_GAME: Partial<Record<Phase, number>> = {
  bidding: 2,
  trump: 2,
  partner: 2,
  discard: 2,
  handover: 2,
  opinion: 2,
  decision: 2,
  play: 6,
};
export const WARM_UP = 50;
export const P95_MS = 300;
export const MAX_MS = 1000;

export interface TimedPosition {
  view: SeatView;
  seed: number;
}

/** The fixed positions of gate 8, made afresh each time: decisions with more than one legal action, from version 1 playing itself on the timing seeds. */
export function timingPositions(): TimedPosition[] {
  const left = { ...QUOTAS };
  const out: TimedPosition[] = [];
  const total = Object.values(QUOTAS).reduce((a, b) => a + b, 0);
  for (let j = 0; out.length < total; j++) {
    const taken: Partial<Record<Phase, number>> = {};
    let g = newGame({ seed: gateSeed('timing', j), settings: COMBOS[j % 4]!, human: null });
    while (g.hand.phase !== 'gameOver') {
      const seat = g.hand.toAct;
      if (seat === null) {
        g = applyAction(g, { type: 'continue' });
        continue;
      }
      const view = viewFor(g, seat);
      const phase = g.hand.phase;
      if (view.legal.length > 1 && (left[phase] ?? 0) > 0 && (taken[phase] ?? 0) < (PER_GAME[phase] ?? 0)) {
        left[phase]!--;
        taken[phase] = (taken[phase] ?? 0) + 1;
        out.push({ view, seed: decisionSeed(g, seat) });
      }
      g = applyAction(g, ruleOfThumb(view));
    }
  }
  return out;
}

export interface TimingResult {
  positions: number;
  /** Milliseconds: the time within which 95% of the decisions finished, and the slowest. */
  p95: number;
  max: number;
  capped: number;
  errors: number;
  passed: boolean;
}

/** The bar of gate 8 applied to a list of times in milliseconds. */
export function judge(times: number[], capped: number, errors: number): TimingResult {
  const sorted = [...times].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!;
  const max = sorted[sorted.length - 1]!;
  return {
    positions: sorted.length,
    p95,
    max,
    capped,
    errors,
    passed: p95 <= P95_MS && max <= MAX_MS && capped === 0 && errors === 0,
  };
}

/** Spec 7.5 gate 8: each position decided once, alone, after a warm-up. Tests pass fewer positions and a fake clock. */
export function runTiming(
  positions: TimedPosition[] = timingPositions(),
  now: () => number = () => performance.now(),
): TimingResult {
  for (const p of positions.slice(0, WARM_UP)) decide(p.view, p.seed);
  const times: number[] = [];
  let capped = 0;
  let errors = 0;
  for (const p of positions) {
    const start = now();
    const d = decide(p.view, p.seed);
    times.push(now() - start);
    if (d.note === 'capped') capped++;
    if (d.note === 'error') errors++;
  }
  return judge(times, capped, errors);
}
