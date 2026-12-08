// The controller holds the game, takes the human's actions and saves after each change (spec 8.2).
// It contains no rules: what is legal is read from the human's view, and the engine does the rest.
import {
  applyAction,
  decisionSeed,
  newGame as dealNewGame,
  setSettings as changeRules,
  viewFor,
  type Action,
  type GameState,
  type Seat,
  type SeatView,
  type Settings,
} from '../engine/index.ts';
import type { Bots } from './bots.ts';
import {
  clearGame,
  loadGame,
  loadPrefs,
  saveGame,
  savePrefs,
  type KeyValue,
  type Prefs,
  type Speed,
} from './storage.ts';

export interface Timers {
  set(ms: number, fn: () => void): number;
  clear(id: number): void;
}

export interface ControllerDeps {
  storage: KeyValue;
  bots: Bots;
  timers: Timers;
  /** 32 lower-case hex characters. */
  randomSeed(): string;
  /** A clock in milliseconds, used only to measure how long the page was hidden. */
  now(): number;
  isHidden(): boolean;
  onVisibilityChange(fn: () => void): void;
  pace: 'normal' | 'off';
  fixedSeed: string | null;
  atSafePoint?: (where: 'home' | 'deal') => Promise<void>;
  onGameStarted?: () => void;
  switchedAt?: 'home' | 'deal' | null;
}

export interface Snapshot {
  screen: 'home' | 'table';
  view: SeatView | null;
  canContinue: boolean;
  prefs: Prefs;
  paused: boolean;
  waitingForTap: boolean;
  thinking: Seat | null;
  cannotSave: boolean;
  botsFellBack: boolean;
  notice: string | null;
}

export interface Controller {
  getSnapshot(): Snapshot;
  subscribe(listener: () => void): () => void;
  newGame(): void;
  continueGame(): void;
  act(action: Action): void;
  actAll(actions: Action[]): void;
  nextHand(): void;
  skipToResult(): void;
  carryOn(): void;
  pause(): void;
  resume(): void;
  goHome(): void;
  setSettings(settings: Settings): void;
  setSpeed(speed: Speed): void;
}

/** In milliseconds: `bot` is the wait before a computer player acts, `trick` how long a finished trick stays on the table. */
export const PACE: Record<Speed, { bot: number; trick: number }> = {
  relaxed: { bot: 1500, trick: 2200 },
  normal: { bot: 900, trick: 1500 },
  fast: { bot: 400, trick: 800 },
};
export const LONG_ABSENCE_MS = 30_000;

export function createController(deps: ControllerDeps): Controller {
  let prefs = loadPrefs(deps.storage);
  let game: GameState | null = null;
  let screen: 'home' | 'table' = 'home';
  let cannotSave = false;
  let notice: string | null = null;
  let fixedSeedUsed = false;
  let timer: number | null = null;
  let thinking: Seat | null = null;
  /** Identifies the one answer from a computer player that may still be used; any change voids it. */
  let pendingAsk: object | null = null;
  let skipping = false;
  /** True from the tap on "Next hand" until the hand is dealt. */
  let dealing = false;
  const listeners = new Set<() => void>();

  // Home can say at once when the device refuses storage.
  try {
    savePrefs(deps.storage, prefs);
  } catch {
    cannotSave = true;
  }

  const loaded = loadGame(deps.storage, deps.randomSeed);
  if (loaded.kind === 'ok' || loaded.kind === 'redealt') {
    game = loaded.game;
    screen = 'table';
    if (loaded.kind === 'redealt') {
      notice = loaded.notice;
      persist();
    }
  } else if (loaded.kind === 'discarded') {
    notice = loaded.notice;
    clearGame(deps.storage);
  }

  function persist(): void {
    if (game === null) return;
    try {
      saveGame(deps.storage, game);
      cannotSave = false;
    } catch {
      cannotSave = true;
    }
  }

  function build(): Snapshot {
    return {
      screen,
      view: game === null ? null : viewFor(game, 0),
      canContinue: game !== null && game.hand.phase !== 'gameOver',
      prefs,
      paused: false,
      waitingForTap: false,
      thinking,
      cannotSave,
      botsFellBack: deps.bots.fellBack(),
      notice,
    };
  }

  let snapshot = build();
  function publish(): void {
    snapshot = build();
    for (const listener of [...listeners]) listener();
  }

  /** Every change cancels the pending timer, publishes, and then sets the next timer (at most one at a time). */
  function changed(): void {
    if (timer !== null) deps.timers.clear(timer);
    timer = null;
    pendingAsk = null;
    thinking = null;
    publish();
    schedule();
  }

  const delays = (): { bot: number; trick: number } =>
    deps.pace === 'off' || skipping ? { bot: 0, trick: 0 } : PACE[prefs.speed];

  function schedule(): void {
    if (game === null || screen !== 'table' || dealing) return;
    const phase = game.hand.phase;
    if (phase === 'handEnd' || phase === 'gameOver') {
      skipping = false;
      return;
    }
    if (phase === 'trickEnd') {
      timer = deps.timers.set(delays().trick, () => {
        timer = null;
        if (game !== null) step(game, { type: 'continue' });
      });
      return;
    }
    const seat = viewFor(game, 0).toAct;
    if (seat === null || seat === 0) return;
    timer = deps.timers.set(delays().bot, () => {
      timer = null;
      askBot(seat);
    });
  }

  /** Applies an action the engine must accept, whoever it is for; the engine's refusal is not shown. */
  function step(state: GameState, action: Action): boolean {
    try {
      game = applyAction(state, action);
    } catch {
      return false;
    }
    persist();
    changed();
    return true;
  }

  function askBot(seat: Seat): void {
    if (game === null) return;
    const asked = game;
    const token = {};
    pendingAsk = token;
    thinking = seat;
    publish();
    void deps.bots.ask(viewFor(asked, seat), decisionSeed(asked, seat), asked.turn).then((answer) => {
      if (pendingAsk !== token || game !== asked) return;
      if (step(asked, answer)) return;
      // A computer player can never stop the game: an answer the engine refuses is replaced (spec 8.2).
      const first = viewFor(asked, seat).legal[0];
      if (first === undefined || !step(asked, first)) {
        thinking = null;
        publish();
      }
    });
  }

  const isLegal = (state: GameState, action: Action): boolean => {
    const wanted = JSON.stringify(action);
    return viewFor(state, 0).legal.some((legal) => JSON.stringify(legal) === wanted);
  };

  function run(actions: Action[]): void {
    if (game === null || screen !== 'table' || dealing) return;
    try {
      let next = game;
      for (const action of actions) {
        if (!isLegal(next, action)) return;
        next = applyAction(next, action);
      }
      game = next;
    } catch {
      return; // An engine error never reaches the screen (spec 8.2).
    }
    persist();
    changed();
  }

  schedule();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    newGame() {
      const seed = deps.fixedSeed !== null && !fixedSeedUsed ? deps.fixedSeed : deps.randomSeed();
      fixedSeedUsed = true;
      game = dealNewGame({ seed, settings: prefs.settings, human: 0 });
      screen = 'table';
      notice = null;
      skipping = false;
      persist();
      changed();
    },
    continueGame() {
      if (game === null) return;
      screen = 'table';
      changed();
    },
    act: (action) => run([action]),
    actAll: (actions) => run(actions),
    nextHand() {
      if (game === null || screen !== 'table' || dealing || game.hand.phase !== 'handEnd') return;
      const waiting = game;
      const deal = (): void => {
        dealing = false;
        if (game === waiting) step(waiting, { type: 'continue' });
        else changed();
      };
      if (deps.atSafePoint === undefined) {
        step(waiting, { type: 'continue' });
        return;
      }
      dealing = true;
      changed();
      let settled: Promise<void>;
      try {
        settled = Promise.resolve(deps.atSafePoint('deal'));
      } catch {
        settled = Promise.resolve(); // A hook that throws counts as settled; the deal goes on.
      }
      void settled.then(deal, deal);
    },
    skipToResult() {
      if (game === null || screen !== 'table' || dealing) return;
      const phase = game.hand.phase;
      if (viewFor(game, 0).sittingOut !== 0 || phase === 'handEnd' || phase === 'gameOver') return;
      skipping = true;
      changed();
    },
    carryOn() {},
    pause() {},
    resume() {},
    goHome() {
      screen = 'home';
      skipping = false;
      if (game !== null && game.hand.phase === 'gameOver') {
        game = null;
        clearGame(deps.storage);
      }
      changed();
    },
    setSettings(settings) {
      prefs = { ...prefs, settings };
      try {
        savePrefs(deps.storage, prefs);
      } catch {
        cannotSave = true;
      }
      if (game !== null) {
        game = changeRules(game, settings);
        persist();
      }
      changed();
    },
    setSpeed(speed) {
      prefs = { ...prefs, speed };
      try {
        savePrefs(deps.storage, prefs);
      } catch {
        cannotSave = true;
      }
      changed();
    },
  };
}
