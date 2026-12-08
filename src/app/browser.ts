// The browser's side of the controller: everything it needs from a real page (spec 8.2).
import { createBots, type BotReply, type WorkerLike } from './bots.ts';
import type { ControllerDeps } from './controller.ts';
import type { KeyValue } from './storage.ts';

/** The page address hooks: `?seed=<32 lower-case hex>` fixes the first deal, `?pace=off` removes the delays. */
export function addressHooks(search: string): { fixedSeed: string | null; pace: 'normal' | 'off' } {
  const params = new URLSearchParams(search);
  const seed = params.get('seed');
  return {
    fixedSeed: seed !== null && /^[0-9a-f]{32}$/.test(seed) ? seed : null,
    pace: params.get('pace') === 'off' ? 'off' : 'normal',
  };
}

export function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** `window.localStorage`, or a stand-in that saves nothing where the browser refuses it. */
export function deviceStorage(): KeyValue {
  try {
    return window.localStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error('Storage is not available.');
      },
      removeItem: () => {},
    };
  }
}

function makeWorker(): WorkerLike {
  const worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
  const like: WorkerLike = {
    postMessage: (message) => worker.postMessage(message),
    terminate: () => worker.terminate(),
    onmessage: null,
    onerror: null,
  };
  worker.onmessage = (event: MessageEvent<BotReply>) => like.onmessage?.({ data: event.data });
  worker.onerror = (event) => like.onerror?.(event);
  return like;
}

export function browserDeps(): ControllerDeps {
  return {
    storage: deviceStorage(),
    bots: createBots(makeWorker),
    timers: {
      set: (ms, fn) => window.setTimeout(fn, ms),
      clear: (id) => window.clearTimeout(id),
    },
    randomSeed,
    now: () => Date.now(),
    isHidden: () => document.visibilityState === 'hidden',
    reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    onVisibilityChange: (fn) => document.addEventListener('visibilitychange', fn),
    ...addressHooks(window.location.search),
  };
}
