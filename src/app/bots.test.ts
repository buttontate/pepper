import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameFromDeal, viewFor, type Action } from '../engine/index.ts';
import { DEAL_A, bid, pass } from '../engine/testkit.ts';
import { createBots, type BotReply, type BotRequest, type WorkerLike } from './bots.ts';

class FakeWorker implements WorkerLike {
  posted: BotRequest[] = [];
  stopped = false;
  onmessage: WorkerLike['onmessage'] = null;
  onerror: WorkerLike['onerror'] = null;
  postMessage(message: BotRequest) {
    this.posted.push(message);
  }
  terminate() {
    this.stopped = true;
  }
  answer(action: Action, request = this.posted[this.posted.length - 1]!, note: BotReply['note'] = null) {
    this.onmessage?.({ data: { id: request.id, turn: request.turn, action, note } });
  }
}

/** West is first to speak. The worker would bid 4; the simpler method passes. */
const view = viewFor(gameFromDeal({ hands: DEAL_A, dealer: 0 }), 1);
const SMART = bid(1, 4);
const SIMPLE = pass(1);

function setup(make?: () => WorkerLike) {
  const workers: FakeWorker[] = [];
  const bots = createBots(
    make ??
      (() => {
        const w = new FakeWorker();
        workers.push(w);
        return w;
      }),
    () => SIMPLE,
  );
  return { bots, workers };
}
const settled = async (p: Promise<Action>) => Promise.race([p, Promise.resolve('pending' as const)]);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the bot worker client', () => {
  it('sends the view, the seed and the number of the state, and resolves with the answer (8.2)', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 99, 7);
    expect(workers).toHaveLength(1);
    expect(workers[0]!.posted).toEqual([{ id: workers[0]!.posted[0]!.id, turn: 7, view, seed: 99 }]);
    workers[0]!.answer(SMART);
    await expect(asked).resolves.toEqual(SMART);
    expect(bots.fellBack()).toBe(false);
    void bots.ask(view, 100, 8);
    expect(workers).toHaveLength(1); // one worker, reused
  });
  it('ignores an answer that belongs to no request still waiting', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 99, 7);
    workers[0]!.onmessage?.({ data: { id: -5, turn: 7, action: SMART, note: null } });
    expect(await settled(asked)).toBe('pending');
  });
  it('answers by the simpler method after 8 seconds of silence, and gives a fresh worker one more chance', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 99, 7);
    await vi.advanceTimersByTimeAsync(7999);
    expect(await settled(first)).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    await expect(first).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([false, true]);
    workers[0]!.answer(SMART); // too late: ignored
    const second = bots.ask(view, 100, 8);
    expect(workers).toHaveLength(2);
    workers[1]!.answer(SMART);
    await expect(second).resolves.toEqual(SMART);
    // cancel() settles what is waiting by the simpler method, counts no miss and keeps the worker (F6).
    const c = setup();
    const waiting = c.bots.ask(view, 1, 1);
    c.bots.cancel();
    await expect(waiting).resolves.toEqual(SIMPLE);
    expect(vi.getTimerCount()).toBe(0);
    c.workers[0]!.answer(SMART); // late: ignored
    expect(c.workers[0]!.stopped).toBe(false);
    const next = c.bots.ask(view, 2, 2);
    expect(c.workers).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(next).resolves.toEqual(SIMPLE);
    expect(c.bots.fellBack()).toBe(false);
  });
  it('stops using the worker after no answer twice running (7.4)', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 1, 1);
    await vi.advanceTimersByTimeAsync(8000);
    const second = bots.ask(view, 2, 2);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(first).resolves.toEqual(SIMPLE);
    await expect(second).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    await expect(bots.ask(view, 3, 3)).resolves.toEqual(SIMPLE);
    expect(workers).toHaveLength(2); // no third worker
    expect(vi.getTimerCount()).toBe(0);
  });
  it('falls back at once when the worker cannot be created (7.4)', async () => {
    const { bots } = setup(() => {
      throw new Error('no workers here');
    });
    await expect(bots.ask(view, 1, 1)).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('falls back at once when a worker that has never answered raises an error, answering what was waiting (7.4)', async () => {
    const { bots, workers } = setup();
    const asked = bots.ask(view, 1, 1);
    workers[0]!.onerror?.(new Error('boom'));
    await expect(asked).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([true, true]);
    await expect(bots.ask(view, 2, 2)).resolves.toEqual(SIMPLE);
    expect(workers).toHaveLength(1);
  });
  it('counts an error from a worker that has answered as one miss, and stops after two misses running (7.4)', async () => {
    const { bots, workers } = setup();
    const first = bots.ask(view, 1, 1);
    workers[0]!.answer(SMART);
    await expect(first).resolves.toEqual(SMART);
    const second = bots.ask(view, 2, 2);
    workers[0]!.onerror?.(new Error('boom'));
    await expect(second).resolves.toEqual(SIMPLE);
    expect([bots.fellBack(), workers[0]!.stopped]).toEqual([false, true]);
    const third = bots.ask(view, 3, 3);
    expect(workers).toHaveLength(2);
    workers[1]!.answer(SMART);
    await expect(third).resolves.toEqual(SMART);
    // The good answer cleared the count: this error is one miss again, and the silence after it is the second running.
    const fourth = bots.ask(view, 4, 4);
    workers[1]!.onerror?.(new Error('boom'));
    await expect(fourth).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(false);
    const fifth = bots.ask(view, 5, 5);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(fifth).resolves.toEqual(SIMPLE);
    expect(bots.fellBack()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    // A reply that says the simulation failed is answered, and counts as a miss; two in a row give the worker up (F2).
    const e = setup();
    const e1 = e.bots.ask(view, 1, 1);
    e.workers[0]!.answer(SMART, undefined, 'error');
    await expect(e1).resolves.toEqual(SMART);
    expect([e.bots.fellBack(), e.workers[0]!.stopped]).toEqual([false, false]);
    const e2 = e.bots.ask(view, 2, 2);
    e.workers[0]!.answer(SMART, undefined, 'error');
    await expect(e2).resolves.toEqual(SMART);
    expect([e.bots.fellBack(), e.workers[0]!.stopped]).toEqual([true, true]);
    // A normal reply, capped or not, clears the count.
    const n = setup();
    for (const note of ['error', null, 'error', 'capped', 'error'] as const) {
      const p = n.bots.ask(view, 1, 1);
      n.workers[0]!.answer(SMART, undefined, note);
      await expect(p).resolves.toEqual(SMART);
    }
    expect(n.bots.fellBack()).toBe(false);
  });
});
