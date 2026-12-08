import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../engine/index.ts';
import { pass } from '../engine/testkit.ts';
import { LONG_ABSENCE_MS } from './controller.ts';
import { harness, opened, type Options } from './controller.testkit.ts';
import { firstToSpeak, handScored, handScoredByNorth } from './states.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const normal = (options: Options = {}) => harness({ hold: true, reducedMotion: false, ...options });
const prefsAt = (speed: string) => JSON.stringify({ v: 1, settings: DEFAULT_SETTINGS, speed });

describe('the controller: the deal is shown', () => {
  it('holds a new game for 1500 ms at Normal, then waits the usual pause before West is asked (6.3 step 1, 6.5, 8.2)', async () => {
    const h = normal();
    h.controller.newGame();
    expect(h.snap().showingDeal).toEqual({ hand: 1, ms: 1500 });
    await vi.advanceTimersByTimeAsync(1499);
    expect(h.snap().showingDeal).not.toBeNull();
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it.each([
    ['relaxed', 2000, 1500],
    ['normal', 1500, 900],
    ['fast', 0, 400],
  ] as const)('a deal at %s lasts %i ms (6.5)', async (speed, ms, bot) => {
    const h = normal({ prefs: prefsAt(speed) });
    h.controller.newGame();
    if (ms === 0) {
      expect(h.snap().showingDeal).toBeNull();
    } else {
      expect(h.snap().showingDeal).toEqual({ hand: 1, ms });
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(h.snap().showingDeal).not.toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(h.snap().showingDeal).toBeNull();
    }
    await vi.advanceTimersByTimeAsync(bot - 1);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('shows no deal when the device asks for reduced motion (6.5)', async () => {
    const h = normal({ reducedMotion: true });
    h.controller.newGame();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('asks for reduced motion each time a hand is dealt (6.5)', () => {
    const h = normal();
    h.controller.newGame();
    expect(h.snap().showingDeal).not.toBeNull();
    h.flags.reducedMotion = true;
    h.controller.newGame();
    expect(h.snap().showingDeal).toBeNull();
  });
  it('shows no deal with pace off (8.2)', async () => {
    const h = normal({ pace: 'off' });
    h.controller.newGame();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.asks).toHaveLength(1);
  });
  it('shows no deal while the page is hidden (6.3 step 1)', () => {
    const h = normal();
    h.flags.hidden = true;
    h.controller.newGame();
    expect(h.snap().showingDeal).toBeNull();
  });
  it.each([
    ['without a safe point to wait for', {}],
    ['with a safe point to wait for', { atSafePoint: () => Promise.resolve() }],
  ] as const)('shows the deal of the next hand after "Next hand", %s (6.3 step 1)', async (_name, extra) => {
    const h = opened(handScored(), { hold: true, reducedMotion: false, ...extra });
    h.controller.nextHand();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.snap().showingDeal).toEqual({ hand: 2, ms: 1500 });
    await vi.advanceTimersByTimeAsync(1500 + 899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it.each([
    ['without a safe point to wait for', {}],
    ['with a safe point to wait for', { atSafePoint: () => Promise.resolve() }],
  ] as const)('shows no deal when "See result" ends the game, %s (6.3 step 1, 6.4)', async (_name, extra) => {
    // South needs 4 to win the game at 27, and makes it.
    const h = opened(handScored([27, 5]), { hold: true, reducedMotion: false, ...extra });
    h.controller.nextHand();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.view()).toMatchObject({ phase: 'gameOver', winner: 0 });
    expect(h.snap().showingDeal).toBeNull();
  });
  it('does not start over when something changes in the middle of a deal (6.3 step 1)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(1000);
    h.controller.setSpeed('normal');
    await vi.advanceTimersByTimeAsync(499);
    expect(h.snap().showingDeal).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(h.snap().showingDeal).toBeNull();
  });
  it('ends at once on endDeal, and the first computer player still waits its pause (6.3 step 1)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(300);
    h.controller.endDeal();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
    h.controller.endDeal(); // nothing is shown: nothing happens
    expect(h.snap().showingDeal).toBeNull();
  });
  it('ends when a panel opens, and does not come back afterwards (6.5, 8.2)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(300);
    h.controller.pause();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.asks).toHaveLength(0);
    h.controller.resume();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('ends when the player goes Home, and does not come back afterwards (6.5, 8.2)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(300);
    h.controller.goHome();
    expect(h.snap().showingDeal).toBeNull();
    h.controller.continueGame();
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('ends when the page becomes hidden, and does not come back afterwards (6.5, 8.2)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(300);
    h.setHidden(true);
    expect(h.snap().showingDeal).toBeNull();
    h.setHidden(false);
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it('starts afresh when a new game is begun in the middle of a deal (6.3 step 1)', async () => {
    const h = normal();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(1000);
    h.controller.newGame();
    expect(h.snap().showingDeal).toEqual({ hand: 1, ms: 1500 });
    await vi.advanceTimersByTimeAsync(1499);
    expect(h.snap().showingDeal).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(h.snap().showingDeal).toBeNull();
    expect(h.asks).toHaveLength(0);
  });
  type Opened = ReturnType<typeof opened>;
  it.each([
    [
      'behind a panel opened while "Next hand" waits for its safe point',
      (h: Opened) => h.controller.pause(),
      (h: Opened) => h.controller.resume(),
    ],
    [
      'once a long absence during that wait has the game wait for a tap',
      async (h: Opened) => {
        h.setHidden(true);
        await vi.advanceTimersByTimeAsync(LONG_ABSENCE_MS + 1);
        h.setHidden(false);
      },
      (h: Opened) => h.controller.carryOn(),
    ],
  ])('begins no deal %s, and play then goes on as after any deal (6.5, 8.2)', async (_when, meanwhile, then) => {
    let reachSafePoint = () => {};
    const atSafePoint = () => new Promise<void>((resolve) => (reachSafePoint = resolve));
    const h = opened(handScored(), { hold: true, reducedMotion: false, atSafePoint });
    h.controller.nextHand();
    await meanwhile(h);
    reachSafePoint();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.view().handNumber).toBe(2);
    expect(h.snap().showingDeal).toBeNull();
    then(h);
    expect(h.snap().showingDeal).toBeNull();
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
  });
  it("refuses the human's call while the deal is shown (8.2)", async () => {
    const h = opened(handScoredByNorth(), { hold: true, reducedMotion: false });
    h.controller.nextHand();
    expect(h.snap().showingDeal).toEqual({ hand: 2, ms: 1500 });
    expect(h.view()).toMatchObject({ phase: 'bidding', toAct: 0 });
    const before = h.saves();
    h.controller.act(pass(0));
    h.controller.actAll([pass(0)]);
    expect(h.view().toAct).toBe(0);
    expect(h.saves()).toBe(before);
    h.controller.endDeal();
    h.controller.act(pass(0));
    expect(h.view().toAct).toBe(1);
  });
  it('never shows a deal for a game opened from storage, nor for the hand dealt on the reload of an update (6.5)', () => {
    expect(opened(firstToSpeak(), { hold: true, reducedMotion: false }).snap().showingDeal).toBeNull();
    const reloaded = harness({ game: handScored(), switchedAt: 'deal', hold: true, reducedMotion: false });
    expect(reloaded.view().handNumber).toBe(2);
    expect(reloaded.snap().showingDeal).toBeNull();
  });
});
