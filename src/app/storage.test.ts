// src/app/storage.test.ts
import { describe, expect, it } from 'vitest';
import { applyAction, legalActions, newGame, type GameState } from '../engine/index.ts';
import { CONTINUE, run } from '../engine/testkit.ts';
import v1 from './saves/v1.json';
import { handScored, midTrick } from './states.ts';
import {
  DEFAULT_PREFS,
  NOTICE_DISCARDED,
  NOTICE_REDEALT,
  PREFS_KEY,
  SAVE_KEY,
  loadGame,
  loadPrefs,
  saveGame,
  savePrefs,
  type KeyValue,
} from './storage.ts';

const FRESH = 'ffeeddccbbaa99887766554433221100';
const fresh = () => FRESH;

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  const kv: KeyValue = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void (writes++, map.set(k, v)),
    removeItem: (k) => void map.delete(k),
  };
  return { kv, map, writes: () => writes };
}
const holding = (save: unknown) => memory({ [SAVE_KEY]: typeof save === 'string' ? save : JSON.stringify(save) }).kv;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const gameOf = (loaded: unknown) => (loaded as { game: GameState }).game;

describe('saving a game', () => {
  it('loads every state of whole games exactly as it was saved, under all four settings (11.1 item 3)', () => {
    let states = 0;
    let n = 0;
    for (const lowestBid of [1, 3] as const) {
      for (const noTrumpLead of ['left', 'bidder'] as const) {
        n += 1;
        const m = memory();
        let game = newGame({ seed: n.toString(16).padStart(32, '0'), settings: { lowestBid, noTrumpLead }, human: 0 });
        // The actions are picked by a small generator of its own, so the walk is the same on every run.
        let x = n * 7919;
        for (;;) {
          saveGame(m.kv, game);
          expect(loadGame(m.kv, fresh)).toEqual({ kind: 'ok', game });
          states += 1;
          const legal = legalActions(game);
          if (legal.length === 0) break;
          x = (x * 1103515245 + 12345) % 2147483648;
          game = applyAction(game, legal[x % legal.length]!);
        }
        expect(game.hand.phase).toBe('gameOver');
      }
    }
    expect(states).toBeGreaterThan(1000);
  });
  it('writes once, under pepper:save, with the format version (8.2, 9.4)', () => {
    const m = memory();
    expect(loadGame(m.kv, fresh)).toEqual({ kind: 'none' });
    saveGame(m.kv, midTrick());
    expect(m.writes()).toBe(1);
    expect([...m.map.keys()]).toEqual(['pepper:save']);
    expect(JSON.parse(m.map.get(SAVE_KEY)!)).toEqual({ v: 1, game: midTrick() });
  });
  it('loads a game saved in the middle of a trick exactly as it was (9.4, 11.1 item 3)', () => {
    const m = memory();
    saveGame(m.kv, midTrick());
    const loaded = loadGame(m.kv, fresh);
    expect(loaded).toEqual({ kind: 'ok', game: midTrick() });
    expect(legalActions(gameOf(loaded))).toEqual(legalActions(midTrick()));
  });
});

describe('saves from released versions (9.4, 11.1 item 3)', () => {
  it('loads the example save of version 1 and plays on from the middle of a trick', () => {
    const loaded = loadGame(holding(v1), fresh);
    expect(loaded.kind).toBe('ok');
    let game = gameOf(loaded);
    expect([game.hand.number, game.hand.phase, game.hand.mode, game.scores, game.history.length]).toEqual([
      2,
      'play',
      'card',
      [4, 2],
      1,
    ]);
    while (game.hand.phase !== 'handEnd') game = applyAction(game, legalActions(game)[0]!);
    expect(game.history).toHaveLength(2);
  });
  it('runs the upgrade steps in order, oldest first', () => {
    const ran: number[] = [];
    const upgrades = { 1: (g: unknown) => (ran.push(1), g), 2: (g: unknown) => (ran.push(2), g) };
    const game = midTrick();
    expect(loadGame(holding({ v: 1, game }), fresh, { version: 3, upgrades })).toEqual({ kind: 'ok', game });
    expect(ran).toEqual([1, 2]);
    expect(loadGame(holding({ v: 2, game }), fresh, { version: 3, upgrades }).kind).toBe('ok');
    expect(ran).toEqual([1, 2, 2]);
    expect(loadGame(holding({ v: 2, game }), fresh).kind).toBe('ok'); // written by a newer version, and still readable
  });
  it('keeps the scores and deals the hand again when a step is missing or fails', () => {
    const failing = {
      1: () => {
        throw new Error('cannot carry this hand');
      },
    };
    for (const upgrades of [{}, failing]) {
      const loaded = loadGame(holding({ v: 1, game: midTrick([12, 9]) }), fresh, { version: 2, upgrades });
      expect(loaded).toMatchObject({ kind: 'redealt', notice: NOTICE_REDEALT, game: { scores: [12, 9], seed: FRESH } });
    }
  });
});

describe('a save that cannot be used as it is (9.4)', () => {
  it('discards a corrupt save and says so in one line', () => {
    const game = midTrick();
    const decided = clone(midTrick([31, 9])); // broken, and the scores already decide the game
    decided.hand.tricks = [];
    const line = handScored().history[0]!;
    // A score-sheet line with a value out of range cannot be kept, so there is nothing to deal the hand again from.
    const withLine = (changes: Record<string, unknown>) =>
      JSON.stringify({ v: 1, game: { ...game, history: [{ ...line, ...changes }] } });
    for (const bad of [
      '',
      'not json',
      '[]',
      '{"v":1}',
      JSON.stringify({ v: 'one', game }),
      JSON.stringify({ v: 1, game: { ...game, scores: [1, 'x'] } }),
      JSON.stringify({ v: 1, game: { ...game, history: 'none' } }),
      JSON.stringify({ v: 1, game: decided }),
      withLine({ bid: 9 }),
      withLine({ bid: 0 }),
      withLine({ bidder: 4 }),
      withLine({ dealer: -1 }),
      withLine({ tricks: [7, 0] }),
      withLine({ tricks: [1.5, 2] }),
      withLine({ tricks: [-1, 2] }),
      withLine({ trump: 5 }),
      withLine({ mode: 'dancing' }),
      withLine({ letGo: 'no' }),
      withLine({ points: [1] }),
    ]) {
      expect(loadGame(holding(bad), fresh)).toEqual({ kind: 'discarded', notice: NOTICE_DISCARDED });
    }
    expect(loadGame(holding({ v: 1, game: { ...game, history: [line] } }), fresh).kind).not.toBe('discarded'); // the line itself is fine
    expect(NOTICE_DISCARDED).toBe('The saved game could not be read, so it was removed.');
  });
  it('deals an unusable hand again from a new seed, keeping scores, dealer, score sheet and settings', () => {
    const second = run(handScored(), CONTINUE, legalActions(run(handScored(), CONTINUE))[0]!); // hand 2 under way, South dealing
    const other = { lowestBid: 1, noTrumpLead: 'bidder' } as const;
    const lostCard = clone(second);
    lostCard.hand.hands[1]!.pop();
    const twoOfOne = clone(second);
    twoOfOne.hand.hands[1]![0] = twoOfOne.hand.hands[2]![0]!;
    const badPhase = { ...clone(second), hand: { ...clone(second.hand), phase: 'dancing' } };
    const badRules = { ...clone(second), hand: { ...clone(second.hand), settings: { lowestBid: 2 } } };
    for (const bad of [lostCard, twoOfOne, badPhase, badRules]) {
      const loaded = loadGame(holding({ v: 1, game: { ...bad, settings: other } }), fresh);
      expect(loaded).toMatchObject({ kind: 'redealt', notice: NOTICE_REDEALT });
      const g = gameOf(loaded);
      expect([g.scores, g.history, g.settings, g.hand.settings, g.hand.number, g.hand.dealer, g.hand.phase]).toEqual([
        [4, 2],
        second.history,
        other,
        other,
        2,
        0,
        'bidding',
      ]);
      expect([g.human, g.seed, second.seed === FRESH]).toEqual([0, FRESH, false]);
      expect(g.hand.hands.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, c) => c));
    }
    expect(NOTICE_REDEALT).toBe(
      'That hand could not be carried over, so it was dealt again. The scores are unchanged.',
    );
  });
  it('deals the same hand again when it was not yet scored, and the next one when it was', () => {
    const noTrick = clone(midTrick());
    noTrick.hand.tricks = [];
    expect(loadGame(holding({ v: 1, game: noTrick }), fresh)).toMatchObject({
      kind: 'redealt',
      game: { scores: [0, 0], hand: { number: 1, dealer: 3 } },
    });
    const atResult = clone(handScored()); // hand 1 is on the score sheet; East dealt it
    atResult.hand.hands[0] = [0];
    const g = gameOf(loadGame(holding({ v: 1, game: atResult }), fresh));
    expect([g.scores, g.history.length, g.hand.number, g.hand.dealer]).toEqual([[4, 2], 1, 2, 0]);
  });
  it('treats storage that cannot be read as empty', () => {
    const kv: KeyValue = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadGame(kv, fresh)).toEqual({ kind: 'none' });
    expect(loadPrefs(kv)).toEqual(DEFAULT_PREFS);
  });
});

describe('preferences: Learn mode (Learn mode 5.1)', () => {
  it('load as off from preferences saved before Learn mode, keeping the rules and speed', () => {
    const kv = memory({
      [PREFS_KEY]: '{"v":1,"settings":{"lowestBid":1,"noTrumpLead":"bidder"},"speed":"fast"}',
    }).kv;
    expect(loadPrefs(kv)).toEqual({
      settings: { lowestBid: 1, noTrumpLead: 'bidder' },
      speed: 'fast',
      learn: false,
    });
  });
  it('load as off when learn is not a boolean, keeping the rest', () => {
    const kv = memory({
      [PREFS_KEY]: '{"v":1,"settings":{"lowestBid":1,"noTrumpLead":"bidder"},"speed":"fast","learn":"yes"}',
    }).kv;
    expect(loadPrefs(kv)).toEqual({
      settings: { lowestBid: 1, noTrumpLead: 'bidder' },
      speed: 'fast',
      learn: false,
    });
  });
  it('round-trip learn: true', () => {
    const m = memory();
    const prefs = { settings: { lowestBid: 3, noTrumpLead: 'left' }, speed: 'normal', learn: true } as const;
    savePrefs(m.kv, prefs);
    expect(loadPrefs(m.kv)).toEqual(prefs);
  });
});

describe('preferences', () => {
  it("start as the owner's table plays, at normal speed, and are kept under pepper:prefs (5.12, 6.5, 8.2)", () => {
    const m = memory();
    expect(loadPrefs(m.kv)).toEqual({
      settings: { lowestBid: 3, noTrumpLead: 'left' },
      speed: 'normal',
      learn: false,
    });
    const prefs = { settings: { lowestBid: 1, noTrumpLead: 'bidder' }, speed: 'fast', learn: false } as const;
    savePrefs(m.kv, prefs);
    expect(JSON.parse(m.map.get(PREFS_KEY)!)).toEqual({ v: 1, ...prefs });
    expect(loadPrefs(m.kv)).toEqual(prefs);
    saveGame(m.kv, midTrick());
    expect([...m.map.keys()].every((k) => k.startsWith('pepper:'))).toBe(true);
    expect(loadPrefs(memory({ [PREFS_KEY]: '{"v":1,"settings":{"lowestBid":2},"speed":"fast"}' }).kv)).toEqual(
      DEFAULT_PREFS,
    );
  });
});
