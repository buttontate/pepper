import { describe, expect, it } from 'vitest';
import { rngFromNumber, viewFor, type Seat } from '../../src/engine/index.ts';
import { COUNTS } from '../seeds.ts';
import { KINDS, checkFair, fairPosition, rearranged } from './fair.ts';

/** Every field of a view, in alphabetical order. A new field must be looked at before it is added here. */
const KEYS = [
  'bid',
  'bidder',
  'calls',
  'cardCounts',
  'dealer',
  'decisionBy',
  'forced',
  'hand',
  'handNumber',
  'handedOver',
  'history',
  'human',
  'legal',
  'letGo',
  'mode',
  'myDiscard',
  'opinion',
  'opinionBy',
  'phase',
  'result',
  'scores',
  'seat',
  'settings',
  'sittingOut',
  'toAct',
  'tricks',
  'tricksWon',
  'trump',
  'winner',
];

describe('fair (7.5 gate 2)', () => {
  const positions = Array.from({ length: COUNTS.fairPositions }, (_, i) => fairPosition(i));

  it('covers every kind of decision, and gives a view with exactly the agreed fields: no seed, no generator, no set-aside cards', () => {
    for (const kind of KINDS)
      expect(positions.filter((g) => g.hand.phase === kind)).toHaveLength(COUNTS.fairPositions / 8);
    for (const g of positions) expect(Object.keys(viewFor(g, g.hand.toAct as Seat)).sort()).toEqual(KEYS);
  });

  it('gives the same view and the same decision when the hidden cards are rearranged', { timeout: 120_000 }, () => {
    const checks = positions.map((_, i) => checkFair(i));
    expect(checks.filter((c) => !c.sameView || !c.sameDecision)).toEqual([]);
    expect(checks.filter((c) => c.moved).length).toBeGreaterThanOrEqual(COUNTS.fairPositions - 2);
    const handedOverMoved = positions.filter(
      (g, i) => rearranged(g, g.hand.toAct as Seat, rngFromNumber(i)).hand.handedOver !== g.hand.handedOver,
    );
    expect(handedOverMoved.length).toBeGreaterThanOrEqual(5); // the handed-over card is hidden from the other team, so it moves
  });
});
