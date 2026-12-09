import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, newGame, viewFor } from '../engine/index.ts';
import { discard, partner, play, playCards, trump } from '../engine/testkit.ts';
import { SEED_WEST_FIRST, harness, opened } from './controller.testkit.ts';
import { southMustDeclare, southToLead } from './states.ts';
import { PREFS_KEY, SAVE_KEY } from './storage.ts';

const OTHER_SEED = '00000000000000000000000000000002';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: starting', () => {
  it('opens at Home with no game on a device that never played', () => {
    const h = harness();
    expect(h.snap()).toMatchObject({
      screen: 'home',
      view: null,
      canContinue: false,
      paused: false,
      waitingForTap: false,
    });
    expect(h.snap().prefs).toEqual({ settings: DEFAULT_SETTINGS, speed: 'normal', learn: false });
  });
  it('starts a new game for seat 0 from a fresh seed and the saved rules, and shows the table (8.2, 8.3)', () => {
    const h = harness({
      prefs: JSON.stringify({ v: 1, settings: { lowestBid: 1, noTrumpLead: 'bidder' }, speed: 'fast' }),
    });
    h.controller.newGame();
    const expected = newGame({ seed: SEED_WEST_FIRST, settings: { lowestBid: 1, noTrumpLead: 'bidder' }, human: 0 });
    expect(h.saved()).toEqual(expected);
    expect(h.snap()).toMatchObject({ screen: 'table', canContinue: true });
    expect(h.view()).toEqual(viewFor(expected, 0));
  });
  it('uses the seed from the page address for the first new game only', () => {
    const h = harness({ fixedSeed: OTHER_SEED });
    h.controller.newGame();
    expect(h.saved().seed).toBe(OTHER_SEED);
    h.controller.newGame();
    expect(h.saved().seed).toBe(SEED_WEST_FIRST);
  });
  it('gives the screen the human view and never the whole game (8.2)', () => {
    const h = harness();
    h.controller.newGame();
    expect(h.view().seat).toBe(0);
    expect(Object.keys(h.view())).not.toContain('rng');
    expect(Object.keys(h.view().hand)).toHaveLength(6);
    expect(JSON.stringify(h.snap())).not.toContain('"hands"');
  });
  it('returns the same snapshot until something changes, then tells its listeners', () => {
    const h = opened(southToLead());
    const before = h.snap();
    expect(h.snap()).toBe(before);
    const seen = h.emitted();
    h.controller.act(play(0, 'JC'));
    expect(h.snap()).not.toBe(before);
    expect(h.emitted()).toBeGreaterThan(seen);
  });
});

describe('the controller: the human acts', () => {
  it('saves after every change with exactly one write (8.2, 9.4)', () => {
    const h = opened(southToLead());
    const before = h.saves();
    h.controller.act(play(0, 'JC'));
    expect(h.saves()).toBe(before + 1);
    expect(h.saved()).toEqual(playCards(southToLead(), 'JC'));
  });
  it('ignores the second tap of a double tap on a card (8.2)', () => {
    const h = opened(southToLead());
    h.controller.act(play(0, 'JC'));
    const turn = h.saved().turn;
    const saves = h.saves();
    h.controller.act(play(0, 'JC'));
    expect(h.saved().turn).toBe(turn);
    expect(h.saves()).toBe(saves);
  });
  it('never lets an engine error reach the screen', () => {
    const h = opened(southToLead());
    const before = h.snap();
    expect(() => h.controller.act(play(0, 'AC'))).not.toThrow();
    expect(() => h.controller.act({ type: 'bid', seat: 0, bid: 9 } as never)).not.toThrow();
    expect(() => h.controller.act(play(1, 'QS'))).not.toThrow();
    expect(h.snap()).toBe(before);
  });
  it('sends the whole declaration as one step: one change, one save (6.3 step 3)', () => {
    const h = opened(southMustDeclare());
    const saves = h.saves();
    const emitted = h.emitted();
    h.controller.actAll([trump(0, 0), partner(0, 'card'), discard(0, '9D')]);
    expect(h.saves()).toBe(saves + 1);
    expect(h.emitted()).toBe(emitted + 1);
    expect(h.view()).toMatchObject({ phase: 'handover', trump: 0, mode: 'card', toAct: 2 });
  });
  it('sends nothing of a declaration when one of its steps is not legal', () => {
    const h = opened(southMustDeclare());
    const before = h.snap();
    const saves = h.saves();
    h.controller.actAll([trump(0, 0), partner(0, 'card'), discard(0, 'QS')]);
    expect(h.snap()).toBe(before);
    expect(h.saves()).toBe(saves);
    expect(h.view().phase).toBe('trump');
  });
  it('keeps playing when storage refuses writes, and says so (9.4)', () => {
    const h = opened(southToLead(), { refuseWrites: true });
    h.controller.act(play(0, 'JC'));
    expect(h.view().toAct).toBe(1);
    expect(h.snap().cannotSave).toBe(true);
    h.flags.refuseWrites = false;
    h.controller.setSpeed('fast');
    h.controller.pause();
    h.controller.resume();
    expect(h.snap().cannotSave).toBe(true);
  });
});

describe('the controller: Learn mode (Learn mode 5.1)', () => {
  it('setLearn turns the preference on and saves it', () => {
    const h = opened(southToLead());
    h.controller.setLearn(true);
    expect(h.snap().prefs.learn).toBe(true);
    expect(JSON.parse(h.map.get(PREFS_KEY)!).learn).toBe(true);
  });
});

describe('the controller: rules, speed and leaving', () => {
  it('saves the two rules and applies them to the game from the next hand (5.12, 6.1 item 6)', () => {
    const h = opened(southToLead());
    h.controller.setSettings({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(JSON.parse(h.map.get(PREFS_KEY)!)).toEqual({
      v: 1,
      settings: { lowestBid: 1, noTrumpLead: 'bidder' },
      speed: 'normal',
      learn: false,
    });
    expect(h.snap().prefs.settings).toEqual({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(h.saved().settings).toEqual({ lowestBid: 1, noTrumpLead: 'bidder' });
    expect(h.view().settings).toEqual(DEFAULT_SETTINGS);
    // A device that refuses the preferences still gets the new rules in the game (9.4).
    const refusing = opened(southToLead(), { refuseWrites: true });
    refusing.controller.setSettings({ lowestBid: 1, noTrumpLead: 'bidder' });
    refusing.flags.refuseWrites = false;
    refusing.controller.act(play(0, 'JC'));
    expect(refusing.saved().settings).toEqual({ lowestBid: 1, noTrumpLead: 'bidder' });
  });
  it('goes Home without losing the game, and comes back to the same point (6.1)', () => {
    const h = opened(southToLead());
    const saved = h.map.get(SAVE_KEY);
    h.controller.goHome();
    expect(h.snap()).toMatchObject({ screen: 'home', canContinue: true });
    expect(h.map.get(SAVE_KEY)).toBe(saved);
    h.controller.continueGame();
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false });
    expect(h.view().toAct).toBe(0);
  });
});

describe('the controller: a device that refuses storage', () => {
  it('says so on Home before a game is begun (8.2, 9.4)', () => {
    expect(harness().snap().cannotSave).toBe(false);
    expect(harness({ refuseWrites: true }).snap()).toMatchObject({ screen: 'home', cannotSave: true });
  });
});
