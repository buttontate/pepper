// src/pwa/updates.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdates, type RegisterOptions, SWITCHED_KEY, takeSwitchedAt } from './updates.ts';

function harness(given: { controlled?: boolean; noWorkers?: boolean; storageBlocked?: boolean } = {}) {
  const onControllerChange: (() => void)[] = [];
  const onVisibility: (() => void)[] = [];
  let ready = (): void => {};
  const container = {
    controller: given.controlled ? ({} as unknown) : null,
    ready: new Promise<void>((resolve) => {
      ready = resolve;
    }),
    addEventListener: (_type: 'controllerchange', listener: () => void) => void onControllerChange.push(listener),
  };
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_type: 'visibilitychange', listener: () => void) => void onVisibility.push(listener),
  };
  let options: RegisterOptions = {};
  const activateWaiting = vi.fn(async () => {});
  const registerSW = vi.fn((given: RegisterOptions) => {
    options = given;
    return activateWaiting;
  });
  /** What the page did on its way out, in order: the note for the page that loads next, and the reload. */
  const log: string[] = [];
  const reload = vi.fn(() => void log.push('reload'));
  const session = {
    getItem: () => null,
    setItem: (key: string, value: string) => {
      if (given.storageBlocked) throw new Error('blocked');
      log.push(`${key}=${value}`);
    },
    removeItem: () => {},
  };
  const registration = { waiting: null as unknown, update: vi.fn(async () => {}) };
  const updates = createUpdates({
    registerSW,
    container: given.noWorkers ? undefined : container,
    doc,
    reload,
    session: () => session,
  });
  return {
    updates,
    registerSW,
    activateWaiting,
    reload,
    registration,
    log,
    options: () => options,
    /** The plugin reports that the worker is registered. */
    registered: () => options.onRegisteredSW?.('./sw.js', registration),
    /** A new version finished downloading and waits. */
    downloaded: () => {
      registration.waiting = {};
      options.onNeedRefresh?.();
    },
    /** A worker takes control of this page. */
    takesControl: () => {
      container.controller = {};
      for (const listener of onControllerChange) listener();
    },
    becomes: (visibility: 'visible' | 'hidden') => {
      doc.visibilityState = visibility;
      for (const listener of onVisibility) listener();
    },
    ready: async () => {
      ready();
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

/** True when the promise has settled by the time already-queued work has run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('offline (9.2)', () => {
  it('says ready only once a service worker is active, which means every file is stored (9.2)', async () => {
    const h = harness();
    h.updates.start();
    h.registered();
    expect(h.updates.getState().offlineReady).toBe(false);
    await h.ready();
    expect(h.updates.getState().offlineReady).toBe(true);
  });

  it('tells its subscribers once when the state changes, and not when it does not', async () => {
    const h = harness();
    const listener = vi.fn();
    const unsubscribe = h.updates.subscribe(listener);
    h.updates.start();
    await h.ready();
    expect(listener).toHaveBeenCalledTimes(1);
    h.downloaded();
    h.downloaded(); // the plugin can report one update twice
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    h.takesControl();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('a browser with no service workers still starts: never ready, nothing to apply', async () => {
    const h = harness({ noWorkers: true });
    h.updates.start();
    expect(h.updates.getState()).toEqual({ offlineReady: false, updateReady: false });
    expect(await settled(h.updates.applyUpdateNow('home'))).toBe(true);
    expect(h.reload).not.toHaveBeenCalled();
  });
});

describe('looking for a new version (9.3)', () => {
  it('looks when the app starts and each time it returns to the foreground, not when it is hidden (9.3)', () => {
    const h = harness({ controlled: true });
    h.updates.start();
    expect(h.registration.update).toHaveBeenCalledTimes(0);
    h.registered();
    expect(h.registration.update).toHaveBeenCalledTimes(1);
    h.becomes('hidden');
    expect(h.registration.update).toHaveBeenCalledTimes(1);
    h.becomes('visible');
    expect(h.registration.update).toHaveBeenCalledTimes(2);
  });

  it('a check with no connection fails quietly', async () => {
    const h = harness({ controlled: true });
    h.registration.update.mockRejectedValue(new TypeError('Failed to fetch'));
    h.updates.start();
    h.registered();
    await expect(h.updates.checkForUpdate()).resolves.toBeUndefined();
  });

  it('never lets the plugin reload the page itself: it passes its own onNeedReload', () => {
    const h = harness();
    h.updates.start();
    expect(h.registerSW).toHaveBeenCalledTimes(1);
    expect(typeof h.options().onNeedReload).toBe('function');
  });

  it('a version that was already waiting when the app started is reported', () => {
    const h = harness({ controlled: true });
    h.registration.waiting = {};
    h.updates.start();
    h.registered();
    expect(h.updates.getState().updateReady).toBe(true);
  });
});

describe('switching versions (9.3)', () => {
  it('with nothing waiting, the safe point passes at once and nothing reloads (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    expect(await settled(h.updates.applyUpdateNow('deal'))).toBe(true);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(h.log).toEqual([]);
  });

  it('before it has started, a safe point passes at once: the app opens on Home before anything is registered', async () => {
    const h = harness({ controlled: true });
    expect(await settled(h.updates.applyUpdateNow('home'))).toBe(true);
    expect(h.log).toEqual([]);
  });

  it('a downloaded version does nothing until a safe point, then is activated and this page reloads once (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    expect(h.updates.getState().updateReady).toBe(true);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(h.reload).not.toHaveBeenCalled();

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.activateWaiting).toHaveBeenCalledTimes(1);
    expect(h.reload).not.toHaveBeenCalled(); // not before the new worker has control
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(await settled(waiting)).toBe(false); // the game does not go on in the old page
  });

  it('works on a page open since its first visit, which the plugin alone would not reload', async () => {
    const h = harness({ controlled: false });
    h.updates.start();
    h.registered();
    h.takesControl(); // the first worker claims the page: not an update
    expect(h.reload).not.toHaveBeenCalled();
    expect(h.updates.getState().updateReady).toBe(false);
    h.downloaded();
    void h.updates.applyUpdateNow('deal');
    h.takesControl();
    expect(h.reload).toHaveBeenCalledTimes(1);
  });

  it('asking twice during the switch activates once and gives the same promise', () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const first = h.updates.applyUpdateNow('deal');
    const second = h.updates.applyUpdateNow('deal');
    expect(second).toBe(first);
    expect(h.activateWaiting).toHaveBeenCalledTimes(1);
  });

  it('a switch under way keeps the latest safe point: Next hand, then Menu to Home, opens Home (9.3)', () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const first = h.updates.applyUpdateNow('deal');
    const second = h.updates.applyUpdateNow('home');
    expect(second).toBe(first);
    h.takesControl();
    expect(h.log).toEqual([`${SWITCHED_KEY}=home`, 'reload']);
  });

  it('if the new worker never takes over, the game goes on with the old version after the wait', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const waiting = h.updates.applyUpdateNow('deal', 4000);
    await vi.advanceTimersByTimeAsync(3999);
    expect(await settled(waiting)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await settled(waiting)).toBe(true);
    expect(h.log).toEqual([]);
  });

  it('a switch that comes after that wait does not reload the page in the hand that has begun (9.3)', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    const waiting = h.updates.applyUpdateNow('deal', 4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await settled(waiting)).toBe(true); // the next hand is dealt on the old version
    h.registration.waiting = null;
    h.takesControl(); // the new worker takes over late
    expect(h.log).toEqual([]);
    void h.updates.applyUpdateNow('home'); // the next safe point
    expect(h.log).toEqual([`${SWITCHED_KEY}=home`, 'reload']);
  });

  it('two tabs: a switch made by another tab does not reload this one until its own safe point', async () => {
    const h = harness({ controlled: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    h.registration.waiting = null; // the other tab activated it
    h.takesControl();
    expect(h.reload).not.toHaveBeenCalled();
    expect(h.updates.getState().updateReady).toBe(true);

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(await settled(waiting)).toBe(false);
  });

  it('two tabs, on a page open since its first visit: the first claim counts as having a controller', async () => {
    const h = harness({ controlled: false });
    h.updates.start();
    h.registered();
    h.takesControl(); // the first worker claims the page
    h.downloaded();
    h.registration.waiting = null; // the other tab activated it
    h.takesControl();
    expect(h.reload).not.toHaveBeenCalled();

    const waiting = h.updates.applyUpdateNow('deal');
    expect(h.reload).toHaveBeenCalledTimes(1);
    expect(h.activateWaiting).not.toHaveBeenCalled();
    expect(await settled(waiting)).toBe(false);
  });
});

describe('the note for the page that loads next (9.3)', () => {
  /** A sessionStorage that holds what it is given. */
  function store(entries: [string, string][] = []) {
    const kept = new Map(entries);
    return {
      kept,
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    };
  }

  it('says where the switch was made, and is written just before the reload (9.3)', () => {
    for (const where of ['home', 'deal'] as const) {
      const h = harness({ controlled: true });
      h.updates.start();
      h.registered();
      h.downloaded();
      void h.updates.applyUpdateNow(where);
      expect(h.log).toEqual([]);
      h.takesControl();
      expect(h.log).toEqual([`${SWITCHED_KEY}=${where}`, 'reload']);
    }
    expect(SWITCHED_KEY).toBe('pepper:switched');
  });

  it('a device that blocks storage still switches', () => {
    const h = harness({ controlled: true, storageBlocked: true });
    h.updates.start();
    h.registered();
    h.downloaded();
    void h.updates.applyUpdateNow('deal');
    h.takesControl();
    expect(h.log).toEqual(['reload']);
  });

  it('is read once by the next page, and then it is gone', () => {
    const session = store([[SWITCHED_KEY, 'deal']]);
    expect(takeSwitchedAt(() => session)).toBe('deal');
    expect(session.kept.size).toBe(0);
    expect(takeSwitchedAt(() => session)).toBeNull();
    session.setItem(SWITCHED_KEY, 'home');
    expect(takeSwitchedAt(() => session)).toBe('home');
  });

  it('anything else under that key, or storage that cannot be read, is no note at all', () => {
    const session = store([[SWITCHED_KEY, 'table']]);
    expect(takeSwitchedAt(() => session)).toBeNull();
    expect(session.kept.size).toBe(0);
    expect(
      takeSwitchedAt(() => {
        throw new Error('blocked');
      }),
    ).toBeNull();
  });
});
