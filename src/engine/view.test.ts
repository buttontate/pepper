import { describe, expect, it } from 'vitest';
import { parseCards } from './cards.ts';
import { legalActions, setSettings } from './game.ts';
import { gameFromDeal } from './setup.ts';
import { DEAL_A, decide, discard, handover, opinion, partner, pass, bid, play, run, southBids } from './testkit.ts';
import type { Seat } from './types.ts';
import { decisionSeed, viewFor } from './view.ts';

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
const SEATS: Seat[] = [0, 1, 2, 3];
const sorted = (codes: string) => parseCards(codes).sort((a, b) => a - b);

describe('the per-seat view', () => {
  it('holds exactly the agreed fields: no seed, no generator, no set-aside cards (7.2)', () => {
    const g = run(
      southBids(4, 0),
      partner(0, 'card'),
      discard(0, '9D'),
      handover(2, '9S'),
      opinion(1, 'maybe'),
      decide(3, true),
      play(0, 'JC'),
    );
    for (const seat of SEATS) expect(Object.keys(viewFor(g, seat)).sort()).toEqual(KEYS);
  });

  it('shows a seat its own cards and only the count of the others', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    const west = viewFor(g, 1);
    expect([west.hand, west.cardCounts, west.seat]).toEqual([sorted('QS 10S KH QH AD KD'), [6, 6, 6, 6], 1]);
  });

  it('shows the discard to the bidder only, and the card passed to the bidder and the partner only (5.7, 6.8)', () => {
    const g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    expect(SEATS.map((s) => viewFor(g, s).myDiscard)).toEqual([12, null, null, null]);
    expect(SEATS.map((s) => viewFor(g, s).handedOver)).toEqual([0, null, 0, null]);
    expect(viewFor(g, 2).hand).toEqual([]);
    expect(viewFor(g, 1).cardCounts).toEqual([6, 6, 0, 6]);
  });

  it('shows the other team the bid, the trump and whether the bidder is alone before it decides (5.8 rule 1)', () => {
    const g = run(southBids(4, 0), partner(0, 'card'), discard(0, '9D'), handover(2, '9S'));
    for (const seat of [1, 3] as const) {
      expect(viewFor(g, seat)).toMatchObject({
        phase: 'opinion',
        bid: 4,
        bidder: 0,
        trump: 0,
        mode: 'card',
        sittingOut: 2,
      });
    }
  });

  it('shows the rules the hand started with after a setting is changed (5.12)', () => {
    const g = setSettings(southBids(4, 4), { lowestBid: 1, noTrumpLead: 'bidder' });
    for (const seat of SEATS) expect(viewFor(g, seat).settings).toEqual({ lowestBid: 3, noTrumpLead: 'left' });
  });

  it('shows everyone what was said and played aloud (5.8 rule 6)', () => {
    const g = run(
      southBids(4, 0),
      partner(0, 'together'),
      opinion(1, 'maybe'),
      decide(3, true),
      play(0, 'JC'),
      play(1, '10S'),
    );
    for (const seat of SEATS) {
      expect(viewFor(g, seat)).toMatchObject({
        calls: [4, 'pass', 'pass', 'pass'],
        bid: 4,
        bidder: 0,
        trump: 0,
        mode: 'together',
        opinionBy: 1,
        opinion: 'maybe',
        decisionBy: 3,
        letGo: false,
        tricks: [{ leader: 0, cards: parseCards('JC 10S'), winner: null }],
        tricksWon: [0, 0],
        toAct: 2,
        phase: 'play',
      });
    }
  });

  it("lists a seat's legal actions only on its turn, and never continue", () => {
    let g = run(southBids(4, 0), partner(0, 'together'), opinion(1, 'maybe'), decide(3, true));
    expect(viewFor(g, 0).legal).toEqual(legalActions(g));
    expect(viewFor(g, 1).legal).toEqual([]);
    g = run(g, play(0, 'JC'), play(1, '10S'), play(2, '9S'), play(3, '9C'));
    expect(SEATS.map((s) => viewFor(g, s).legal)).toEqual([[], [], [], []]);
  });

  it('does not change when hidden cards move between the other seats (7.5 gate 2)', () => {
    const calls = [pass(0), bid(1, 3), pass(2), pass(3)];
    const a = run(gameFromDeal({ hands: DEAL_A, dealer: 3 }), ...calls);
    const swapped = [DEAL_A[0]!, DEAL_A[1]!, DEAL_A[3]!, DEAL_A[2]!]; // North and East trade hands
    const b = run(gameFromDeal({ hands: swapped, dealer: 3 }), ...calls);
    for (const seat of [0, 1] as Seat[]) expect(viewFor(b, seat)).toEqual(viewFor(a, seat));
  });

  it('gives each decision its own seed, the same every time (7.4)', () => {
    const g = gameFromDeal({ hands: DEAL_A, dealer: 3 });
    expect(decisionSeed(g, 0)).toBe(decisionSeed(g, 0));
    expect(new Set([decisionSeed(g, 0), decisionSeed(g, 1), decisionSeed(run(g, pass(0)), 1)]).size).toBe(3);
    expect(decisionSeed(g, 0)).toBe(2233372651);
  });
});
