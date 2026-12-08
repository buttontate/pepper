import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Seat } from '../src/engine/index.ts';
import { TUNING } from '../src/bots/tuning.ts';
import { playGame } from './playGame.ts';
import { highestBid, hybrid, oneOver, random, rule, simulation, withOverrides, type Player } from './players.ts';
import { gateSeed } from './seeds.ts';

const game = (players: Player[], extra: { human?: Seat | null; maxHands?: number; playOutLetGo?: boolean } = {}) =>
  playGame({ seed: gateSeed('legal300', 0), settings: DEFAULT_SETTINGS, human: null, players, ...extra });
const RULES = [rule, rule, rule, rule];

describe('playing a game between four players', () => {
  it('plays to the end, sends continue itself, records every hand, and stops early when asked', () => {
    const r = game(RULES);
    expect(r.winner).not.toBeNull();
    expect([r.illegal, r.capped, r.errors]).toEqual([0, 0, 0]);
    const last = r.hands[r.hands.length - 1]!.result;
    expect(last.number).toBe(r.hands.length);
    expect(Math.max(...last.scoresAfter)).toBeGreaterThanOrEqual(30);
    expect(game(RULES)).toEqual(r);
    const two = game(RULES, { maxHands: 2 });
    expect([two.hands.length, two.winner]).toEqual([2, null]);
  });

  it('records an illegal action, never applies it, and lets version 1 finish the hand (7.5 gate 1)', () => {
    const cheat: Player = (view) => ({
      action: { type: 'pass', seat: ((view.seat + 1) % 4) as Seat },
      estimate: null,
      chance: null,
      note: null,
    });
    const r = game([cheat, rule, rule, rule], { maxHands: 3 });
    expect([r.hands.length, r.illegal]).toEqual([3, 3]); // once in each hand: the rest of the hand is version 1's
    expect(game(RULES, { maxHands: 3 }).hands).toEqual(r.hands);
  });

  it('counts decisions that were capped and decisions that fell back after an error', () => {
    const marked =
      (note: 'capped' | 'error'): Player =>
      (view, seed) => ({ ...rule(view, seed), note });
    const capped = game([marked('capped'), rule, rule, rule], { maxHands: 1 });
    const failed = game([rule, marked('error'), rule, rule], { maxHands: 1 });
    expect([capped.capped, capped.errors, failed.errors, failed.capped].map((n) => n > 0)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('keeps, as the estimate, the chance the bidder gave the contract it chose with its last choice (7.5 gate 6)', () => {
    const sure: Player = (view, seed) => {
      const d = rule(view, seed);
      if (d.action.type === 'bid') return { ...d, estimate: 0.99 }; // the estimate given with the bid is not the one kept
      const last = d.action.type === 'partner' || (d.action.type === 'trump' && view.bid === 7);
      return last ? { ...d, chance: (view.seat + 1) / 10 } : d;
    };
    for (const h of game([sure, sure, sure, sure], { maxHands: 6 }).hands)
      expect(h.estimate).toBe((h.result.bidder + 1) / 10);
    for (const h of game(RULES, { maxHands: 6 }).hands) expect(h.estimate).toBeNull();
  });

  it('plays out a hand that was let go, on the side, to see whether the opinion was right (7.5 gate 6)', () => {
    /** Says no and lets every bid go; everything else as version 1. */
    const quitter: Player = (view, seed) => {
      const want = view.legal.find(
        (a) => (a.type === 'opinion' && a.opinion === 'no') || (a.type === 'decide' && !a.play),
      );
      return want === undefined ? rule(view, seed) : { action: want, estimate: null, chance: null, note: null };
    };
    const quitters = [quitter, quitter, quitter, quitter];
    const r = game(quitters, { maxHands: 8, playOutLetGo: true });
    expect(r.hands.some((h) => h.result.letGo)).toBe(true);
    for (const h of r.hands) {
      expect(h.result.letGo).toBe(h.result.trump !== 3); // only clubs must be played (5.8)
      expect([h.opinion, typeof h.opinionTookTrick]).toEqual(h.result.letGo ? ['no', 'boolean'] : [null, 'object']);
      if (h.result.letGo) expect(h.result.tricks).toEqual([0, 0]); // the side play leaves the real hand alone
    }
    expect(game(quitters, { maxHands: 8 }).hands.map((h) => h.result)).toEqual(r.hands.map((h) => h.result));
  });
});

describe('the players of the harness', () => {
  it('random: any legal action, the same for the same seed', () => {
    const r = game([random, random, random, random], { maxHands: 5 });
    expect([r.hands.length, r.illegal]).toEqual([5, 0]);
    expect(game([random, random, random, random], { maxHands: 5 })).toEqual(r);
  });

  it('highest bid: the highest bid available on every hand, whatever it holds (7.5 gate 7)', () => {
    const r = game([highestBid, rule, rule, rule], { human: 0, maxHands: 3 });
    expect(r.hands.every((h) => h.result.bid === 7)).toBe(true);
    expect([r.hands.some((h) => h.result.bidder === 0), r.illegal]).toEqual([true, 0]);
  });

  it('one over and hybrid: the simulation player, changed only where they say', { timeout: 60_000 }, () => {
    const [sim, over, both] = [simulation(), oneOver(), hybrid()];
    const bids: [number | 'pass', number | 'pass'][] = [];
    const level = (d: ReturnType<Player>) => (d.action.type === 'bid' ? d.action.bid : 'pass');
    const watchOver: Player = (view, seed) => {
      const [mine, theirs] = [over(view, seed), sim(view, seed)];
      if (view.phase !== 'bidding') expect(mine).toEqual(theirs);
      else bids.push([level(theirs), level(mine)]);
      return mine;
    };
    const watchBoth: Player = (view, seed) => {
      const mine = both(view, seed);
      expect(mine).toEqual(view.phase === 'play' ? sim(view, seed) : rule(view, seed));
      return mine;
    };
    const r = game([watchOver, rule, watchBoth, rule], { human: 0, maxHands: 3 });
    expect([r.illegal, bids.length]).toEqual([0, 3]);
    for (const [theirs, mine] of bids)
      expect(theirs === 'pass' ? mine === 'pass' || mine === 3 : mine === Math.min(theirs + 1, 7)).toBe(true);
  });

  it('changes one tuning number at a time for the tune command, and refuses a name it does not know', () => {
    const t = withOverrides(TUNING, ['dealsPlay=20', 'bidThresholds.7=0.95']);
    expect([t.dealsPlay, t.bidThresholds[7], t.bidThresholds[6], t.dealsBid]).toEqual([
      20,
      0.95,
      TUNING.bidThresholds[6],
      TUNING.dealsBid,
    ]);
    expect(TUNING.dealsPlay).not.toBe(20);
    expect(() => withOverrides(TUNING, ['dealsplay=20'])).toThrow();
    expect(() => withOverrides(TUNING, ['dealsPlay=many'])).toThrow();
  });
});
