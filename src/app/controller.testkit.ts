import type { Action, GameState, SeatView } from '../engine/index.ts';
import type { Bots } from './bots.ts';
import { createController, type ControllerDeps } from './controller.ts';
import { PREFS_KEY, SAVE_KEY, type KeyValue } from './storage.ts';

/** Deals with South (the dealer) last to speak, so West, a computer player, acts first. */
export const SEED_WEST_FIRST = '0000000000000000000000000000000c';

/** A fake computer player: a pure function of the view and the seed, as spec 7.4 and 8.2 require of the real ones. */
export const pick = (view: SeatView, seed: number): Action => view.legal[seed % view.legal.length]!;

export interface Ask {
  view: SeatView;
  seed: number;
  turn: number;
  answer(action?: Action): void;
}

export interface Options {
  game?: GameState;
  save?: string;
  prefs?: string;
  pace?: 'normal' | 'off';
  fixedSeed?: string | null;
  hold?: boolean;
  refuseWrites?: boolean;
  atSafePoint?: (where: 'home' | 'deal') => Promise<void>;
  onGameStarted?: () => void;
  switchedAt?: 'home' | 'deal' | null;
  /**
   * Whether the device asks for reduced motion. It defaults to true so that no deal is shown and every test that
   * is not about the deal times a new game as it always has; only the deal's own tests pass false.
   */
  reducedMotion?: boolean;
}

export function harness(options: Options = {}) {
  const map = new Map<string, string>();
  if (options.game) map.set(SAVE_KEY, JSON.stringify({ v: 1, game: options.game }));
  if (options.save !== undefined) map.set(SAVE_KEY, options.save);
  if (options.prefs !== undefined) map.set(PREFS_KEY, options.prefs);
  const writes: string[] = [];
  const flags = {
    hold: options.hold ?? false,
    refuseWrites: options.refuseWrites ?? false,
    hidden: false,
    reducedMotion: options.reducedMotion ?? true,
    fellBack: false,
  };
  const storage: KeyValue = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (flags.refuseWrites) throw new Error('QuotaExceededError');
      writes.push(key);
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  const asks: Ask[] = [];
  let cancelled = 0;
  const bots: Bots = {
    ask: (view, seed, turn) =>
      new Promise<Action>((resolve) => {
        const ask: Ask = { view, seed, turn, answer: (action = pick(view, seed)) => resolve(action) };
        asks.push(ask);
        if (!flags.hold) ask.answer();
      }),
    fellBack: () => flags.fellBack,
    // Answers every ask still waiting; answering a settled promise again does nothing.
    cancel: () => {
      cancelled += 1;
      for (const a of asks) a.answer();
    },
  };
  const handles = new Map<number, ReturnType<typeof setTimeout>>();
  let nextHandle = 1;
  const watchers: (() => void)[] = [];
  let emitted = 0;
  const deps: ControllerDeps = {
    storage,
    bots,
    timers: {
      set: (ms, fn) => {
        const id = nextHandle++;
        handles.set(id, setTimeout(fn, ms));
        return id;
      },
      clear: (id) => clearTimeout(handles.get(id)),
    },
    randomSeed: () => SEED_WEST_FIRST,
    now: () => Date.now(),
    isHidden: () => flags.hidden,
    reducedMotion: () => flags.reducedMotion,
    onVisibilityChange: (fn) => {
      watchers.push(fn);
    },
    pace: options.pace ?? 'normal',
    fixedSeed: options.fixedSeed ?? null,
    atSafePoint: options.atSafePoint,
    onGameStarted: options.onGameStarted,
    switchedAt: options.switchedAt,
  };
  const controller = createController(deps);
  controller.subscribe(() => {
    emitted += 1;
  });
  return {
    controller,
    map,
    flags,
    asks,
    snap: () => controller.getSnapshot(),
    view: () => controller.getSnapshot().view!,
    /** How many times the saved game was written. */
    saves: () => writes.filter((key) => key === SAVE_KEY).length,
    /** The game as it stands in storage. */
    saved: () => (JSON.parse(map.get(SAVE_KEY)!) as { game: GameState }).game,
    emitted: () => emitted,
    /** How many times the controller told the computer players to answer what was waiting. */
    cancels: () => cancelled,
    setHidden(hidden: boolean) {
      flags.hidden = hidden;
      for (const fn of watchers) fn();
    },
  };
}

/** Opens the app on a saved game and taps to carry on. */
export function opened(game: GameState, options: Options = {}) {
  const h = harness({ ...options, game });
  h.controller.carryOn();
  return h;
}
