import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { play } from '../engine/testkit.ts';
import { LONG_ABSENCE_MS } from './controller.ts';
import { harness, opened, pick } from './controller.testkit.ts';
import { handScored, midTrick, southToLead } from './states.ts';
import { NOTICE_DISCARDED, NOTICE_REDEALT, SAVE_KEY } from './storage.ts';
import { whereThingsStand } from './words.ts';

/** Plays the hand out with no delays: the computer players by `pick`, the human by the same rule. */
async function playOut(h: ReturnType<typeof harness>) {
  for (let i = 0; i < 200 && h.view().phase !== 'handEnd'; i++) {
    await vi.advanceTimersByTimeAsync(1);
    if (h.view().legal.length > 0) h.controller.act(pick(h.view(), 7));
  }
  return h.map.get(SAVE_KEY)!;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: the menu pauses the game', () => {
  it('asks nobody while paused, and starts the delay again on resume (6.1)', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(500);
    h.controller.pause();
    expect(h.snap().paused).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.resume();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('drops an answer that arrives after the menu was opened, and asks the same question again (8.2)', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    h.controller.pause();
    expect(h.snap().thinking).toBeNull();
    h.asks[0]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved()).toEqual(midTrick());
    h.controller.resume();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(2);
    expect(h.asks[1]).toMatchObject({ view: h.asks[0]!.view, seed: h.asks[0]!.seed, turn: h.asks[0]!.turn });
    h.asks[1]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
  });
  it('drops an answer that arrives after "New game", even at the same turn number (8.2)', async () => {
    const h = harness({ hold: true });
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(900);
    h.controller.newGame();
    expect(h.saved().turn).toBe(0);
    h.asks[0]!.answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(0);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(2);
  });
});

describe('the controller: the page is hidden', () => {
  it('never moves while hidden, and carries on by itself after a short absence (6.5)', async () => {
    const h = opened(midTrick());
    h.setHidden(true);
    await vi.advanceTimersByTimeAsync(LONG_ABSENCE_MS);
    expect(h.asks).toHaveLength(0);
    expect(h.saved()).toEqual(midTrick());
    h.setHidden(false);
    expect(h.snap().waitingForTap).toBe(false);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
    // Hiding the page cancels the waiting question, so the wait is not counted against the worker.
    const waiting = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    expect(waiting.snap().thinking).toBe(2);
    expect(waiting.cancels()).toBe(0);
    waiting.setHidden(true);
    expect(waiting.cancels()).toBe(1);
    expect(waiting.snap().thinking).toBeNull();
  });
  it('waits for a tap after a longer absence (6.5)', async () => {
    const h = opened(midTrick());
    h.setHidden(true);
    await vi.advanceTimersByTimeAsync(LONG_ABSENCE_MS + 1);
    h.setHidden(false);
    expect(LONG_ABSENCE_MS).toBe(30_000);
    expect(h.snap().waitingForTap).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.carryOn();
    expect(h.snap().waitingForTap).toBe(false);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
});

describe('the controller: opening the app', () => {
  it('shows the table where things stand and waits for a tap before anyone acts (6.5)', async () => {
    const h = harness({ game: midTrick() });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: true, canContinue: true, notice: null });
    expect(whereThingsStand(h.view())).toBe("Us 0, Them 0. You bid 4 in spades. North's turn.");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.asks).toHaveLength(0);
    h.controller.carryOn();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
  it('ignores a tap on a card until the player has tapped to carry on', () => {
    const h = harness({ game: southToLead() });
    h.controller.act(play(0, 'JC'));
    expect(h.saved()).toEqual(southToLead());
    h.controller.carryOn();
    h.controller.act(play(0, 'JC'));
    expect(h.saved().turn).toBe(southToLead().turn + 1);
  });
  it('continues a hand closed in the middle of a trick exactly as it would have gone (8.2, 11.1 item 3)', async () => {
    const straight = await playOut(opened(midTrick(), { pace: 'off' }));
    const closed = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    expect(closed.snap().thinking).toBe(2);
    expect(closed.saved()).toEqual(midTrick());
    const reopened = harness({ save: closed.map.get(SAVE_KEY)!, pace: 'off' });
    reopened.controller.carryOn();
    expect(await playOut(reopened)).toBe(straight);
    expect(JSON.parse(straight)).toMatchObject({ game: { hand: { phase: 'handEnd' } } });
  });
  it('deals the hand again from a fresh seed when it cannot be carried over, says so, and saves it (9.4)', () => {
    const broken = structuredClone(midTrick());
    broken.hand.hands[1]!.pop();
    // Neither the saved game's seed nor the seed in the page address may deal it: either would repeat a deal.
    const h = harness({ game: broken, fixedSeed: '000102030405060708090a0b0c0d0e0f' });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: true, notice: NOTICE_REDEALT });
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 1, scores: [0, 0] });
    expect(h.saved().seed).toBe('0000000000000000000000000000000c');
    expect(h.saved().seed).not.toBe(broken.seed);
    h.controller.carryOn();
    expect(h.snap().notice).toBeNull();
  });
  it('removes a save that cannot be read, says so, and opens at Home (9.4)', () => {
    const h = harness({ save: 'not json' });
    expect(h.snap()).toMatchObject({ screen: 'home', view: null, canContinue: false, notice: NOTICE_DISCARDED });
    expect(h.map.has(SAVE_KEY)).toBe(false);
    h.controller.newGame();
    expect(h.snap().notice).toBeNull();
  });
});

describe('the controller: the hooks for plan 4', () => {
  it("reports the safe point 'home' each time Home is shown", async () => {
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(() => Promise.resolve());
    const h = harness({ atSafePoint });
    expect(atSafePoint.mock.calls).toEqual([['home']]);
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    h.controller.goHome();
    expect(atSafePoint.mock.calls).toEqual([['home'], ['home']]);
  });
  it('waits at Home for the safe point before "Continue game" or "New game" acts, and ignores its failure (9.3)', async () => {
    let settle: (() => void) | undefined;
    let fail: ((reason: Error) => void) | undefined;
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(
      () =>
        new Promise<void>((resolve, reject) => {
          settle = resolve;
          fail = reject;
        }),
    );
    const h = opened(midTrick(), { atSafePoint, hold: true });
    h.controller.goHome();
    h.controller.continueGame();
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.snap().screen).toBe('home');
    settle!();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    expect(h.saved()).toEqual(midTrick());
    h.controller.goHome();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.snap().screen).toBe('home');
    expect(h.saved()).toEqual(midTrick());
    fail!(new Error('no network'));
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().screen).toBe('table');
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 1, tricks: [] });
    expect(atSafePoint.mock.calls).toEqual([['home'], ['home']]);
  });
  it('reports a game started: a new game, a saved game opened, a game continued from Home', () => {
    const onGameStarted = vi.fn();
    const h = harness({ onGameStarted });
    expect(onGameStarted).toHaveBeenCalledTimes(0);
    h.controller.newGame();
    expect(onGameStarted).toHaveBeenCalledTimes(1);
    h.controller.goHome();
    h.controller.continueGame();
    expect(onGameStarted).toHaveBeenCalledTimes(2);
    harness({ game: midTrick(), onGameStarted });
    expect(onGameStarted).toHaveBeenCalledTimes(3);
  });
});

describe('the controller: opening after a switch to a new version (9.3)', () => {
  it('opens on Home after a switch made at Home, with no tap to carry on', async () => {
    const h = harness({ game: midTrick(), switchedAt: 'home', hold: true });
    expect(h.snap()).toMatchObject({ screen: 'home', canContinue: true, waitingForTap: false });
    h.controller.continueGame();
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false });
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
    // A redealt save opened at Home leaves no stale notice behind once the game is continued.
    const broken = structuredClone(midTrick());
    broken.hand.hands[1]!.pop();
    const redealt = harness({ game: broken, switchedAt: 'home', hold: true });
    expect(redealt.snap()).toMatchObject({ screen: 'home', notice: NOTICE_REDEALT });
    redealt.controller.continueGame();
    expect(redealt.snap().notice).toBeNull();
  });
  it('deals the next hand at once after a switch made between hands, with no tap to carry on', async () => {
    const h = harness({ game: handScored(), switchedAt: 'deal', hold: true });
    expect(h.snap()).toMatchObject({ screen: 'table', waitingForTap: false, notice: null });
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 2, scores: [4, 2], toAct: 1 });
    expect(h.saved().hand.number).toBe(2);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.asks).toHaveLength(1);
  });
  it('opens as it always does when a switch between hands finds any other saved state, or none', () => {
    const mid = harness({ game: midTrick(), switchedAt: 'deal' });
    expect(mid.snap()).toMatchObject({ screen: 'table', waitingForTap: true });
    expect(mid.saved()).toEqual(midTrick());
    expect(harness({ switchedAt: 'deal' }).snap()).toMatchObject({ screen: 'home', view: null });
    expect(harness({ game: handScored(), switchedAt: null }).snap()).toMatchObject({ waitingForTap: true });
  });
});
