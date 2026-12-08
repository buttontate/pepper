import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, decisionSeed, viewFor } from '../engine/index.ts';
import { CONTINUE, LINE_4_2, play, playCards } from '../engine/testkit.ts';
import { PACE } from './controller.ts';
import { harness, opened } from './controller.testkit.ts';
import { midTrick, southSitsOut, southToLead } from './states.ts';
import { SAVE_KEY } from './storage.ts';

/** Sixty steps of one millisecond: far less than one pace delay, and enough for a whole hand without delays. */
async function settle() {
  for (let i = 0; i < 60; i++) await vi.advanceTimersByTimeAsync(1);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the controller: computer turns', () => {
  it('waits the pace delay, then asks with the seat view, the decision seed and the turn (7.4, 8.2)', async () => {
    const h = harness({ hold: true });
    h.controller.newGame();
    const game = h.saved();
    expect(h.view().toAct).toBe(1);
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(0);
    expect(h.snap().thinking).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(1);
    expect(h.asks[0]).toMatchObject({ view: viewFor(game, 1), seed: decisionSeed(game, 1), turn: 0 });
    expect(h.snap().thinking).toBe(1);
  });
  it('applies the answer, saves, and moves to the next seat', async () => {
    const h = harness();
    h.controller.newGame();
    await vi.advanceTimersByTimeAsync(900);
    expect(h.saved().turn).toBe(1);
    expect(h.view().toAct).toBe(2);
    expect(h.snap().thinking).toBeNull();
  });
  it.each([
    ['relaxed', 1500, 2200, 2000],
    ['normal', 900, 1500, 1500],
    ['fast', 400, 800, 0],
  ] as const)(
    'paces a %s game: %i ms before a computer action, %i ms for a finished trick (6.5)',
    async (speed, bot, trick, deal) => {
      expect(PACE[speed]).toEqual({ bot, trick, deal });
      const prefs = JSON.stringify({ v: 1, settings: DEFAULT_SETTINGS, speed });
      const h = opened(midTrick(), { hold: true, prefs });
      await vi.advanceTimersByTimeAsync(bot - 1);
      expect(h.asks).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(h.asks).toHaveLength(1);
      h.asks[0]!.answer();
      await vi.advanceTimersByTimeAsync(bot);
      h.asks[1]!.answer();
      await vi.advanceTimersByTimeAsync(0);
      expect(h.view().phase).toBe('trickEnd');
      await vi.advanceTimersByTimeAsync(trick - 1);
      expect(h.view().phase).toBe('trickEnd');
      await vi.advanceTimersByTimeAsync(1);
      expect(h.view().phase).toBe('play');
      expect(h.view().tricks).toHaveLength(3);
    },
  );
  it('ignores a tap that lands while the finished trick is still on the table (8.2)', async () => {
    const h = opened(playCards(southToLead(), 'JC 10S 9S 9C'));
    expect(h.view().phase).toBe('trickEnd');
    h.controller.act(play(0, '9D'));
    h.controller.act(CONTINUE);
    expect(h.view().phase).toBe('trickEnd');
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'play', toAct: 0 });
    h.controller.act(play(0, '9D'));
    expect(h.view().toAct).toBe(1);
  });
  it('does not wait at all with pace off', async () => {
    const h = opened(midTrick(), { pace: 'off' });
    await settle();
    expect(h.view().tricks).toHaveLength(3);
    expect(h.view()).toMatchObject({ phase: 'play', toAct: 0 });
  });
  it('plays a legal action when a computer player answers with one that is not', async () => {
    const h = opened(midTrick(), { hold: true });
    await vi.advanceTimersByTimeAsync(900);
    h.asks[0]!.answer({ type: 'play', seat: 2, card: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().turn).toBe(midTrick().turn + 1);
    expect(h.view().toAct).toBe(3);
  });
});

describe('the controller: between hands', () => {
  /** South needs 4 to win the game at 27, and makes it. */
  const lastTrickPlayed = () => opened(playCards(southToLead([27, 5]), LINE_4_2));
  it('deals the next hand when the human taps "Next hand" (8.2)', async () => {
    const h = opened(playCards(southToLead(), LINE_4_2));
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'handEnd', scores: [4, 2], handNumber: 1 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(h.view().phase).toBe('handEnd');
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ phase: 'bidding', handNumber: 2, dealer: 0 });
  });
  it('awaits the safe point before dealing, and deals even if it fails', async () => {
    let release: (() => void) | undefined;
    let fail: ((reason: Error) => void) | undefined;
    const atSafePoint = vi.fn<(where: 'home' | 'deal') => Promise<void>>(
      () =>
        new Promise<void>((resolve, reject) => {
          release = resolve;
          fail = reject;
        }),
    );
    const h = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    h.controller.nextHand();
    h.controller.nextHand();
    await vi.advanceTimersByTimeAsync(5000);
    expect(atSafePoint.mock.calls).toEqual([['deal']]);
    expect(h.view().handNumber).toBe(1);
    release!();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.view().handNumber).toBe(2);
    const again = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    again.controller.nextHand();
    fail!(new Error('no network'));
    await vi.advanceTimersByTimeAsync(0);
    expect(again.view().handNumber).toBe(2);
    // A rule change while the deal waits makes a new game object; the hand is still dealt when the hook settles.
    const changedRules = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    changedRules.controller.nextHand();
    changedRules.controller.setSettings({ lowestBid: 1, noTrumpLead: 'bidder' });
    release!();
    await vi.advanceTimersByTimeAsync(0);
    expect(changedRules.view().handNumber).toBe(2);
    // "New game" ends the wait: the new game runs and takes taps at once, and the old hook's end deals nothing.
    const fresh = opened(playCards(southToLead(), LINE_4_2), { atSafePoint });
    await vi.advanceTimersByTimeAsync(1500);
    fresh.controller.nextHand();
    const oldRelease = release!;
    fresh.controller.newGame();
    await vi.advanceTimersByTimeAsync(900);
    expect(fresh.saved().turn).toBeGreaterThan(0);
    const before = fresh.emitted();
    oldRelease();
    await vi.advanceTimersByTimeAsync(0);
    expect(fresh.emitted()).toBe(before);
    expect(fresh.view()).toMatchObject({ handNumber: 1, phase: 'bidding' });
    expect(fresh.saved().turn).toBeGreaterThan(0);
  });
  it('shows the game result after the last hand, and keeps it until the player leaves (6.4)', async () => {
    const h = lastTrickPlayed();
    await vi.advanceTimersByTimeAsync(1500);
    expect(h.view()).toMatchObject({ phase: 'handEnd', scores: [31, 7] });
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ phase: 'gameOver', winner: 0 });
    expect(h.snap().canContinue).toBe(false);
    expect(h.saved().hand.phase).toBe('gameOver');
    h.controller.goHome();
    expect(h.snap()).toMatchObject({ screen: 'home', view: null, canContinue: false });
    expect(h.map.has(SAVE_KEY)).toBe(false);
  });
});

describe('the controller: sitting out', () => {
  it('skips to the result without delays, and only for that hand (6.3 step 6)', async () => {
    const h = opened(southSitsOut());
    expect(h.view()).toMatchObject({ sittingOut: 0, phase: 'opinion' });
    const start = Date.now();
    h.controller.skipToResult();
    await settle();
    expect(h.view().phase).toBe('handEnd');
    expect(Date.now() - start).toBeLessThan(PACE.fast.bot);
    h.controller.nextHand();
    expect(h.view()).toMatchObject({ handNumber: 2, toAct: 2 });
    const asked = h.asks.length;
    await vi.advanceTimersByTimeAsync(899);
    expect(h.asks).toHaveLength(asked);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.asks).toHaveLength(asked + 1);
  });
});
