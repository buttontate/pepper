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
  /** Whether the device asks for reduced motion; asked each time a hand is dealt. */
  reducedMotion(): boolean;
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
  /** The deal being shown: the dealt hand's number, and the deal's full length in milliseconds. */
  showingDeal: { hand: number; ms: number } | null;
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
  /** Ends the deal being shown at once; does nothing when none is shown. */
  endDeal(): void;
  setSettings(settings: Settings): void;
  setSpeed(speed: Speed): void;
  setLearn(learn: boolean): void;
}

/**
 * In milliseconds: `bot` is the wait before a computer player acts, `trick` how long a finished trick stays on the table,
 * `deal` how long the deal of a new hand is shown before anyone may act (0: it is not shown).
 */
export const PACE: Record<Speed, { bot: number; trick: number; deal: number }> = {
  relaxed: { bot: 1500, trick: 2200, deal: 2000 },
  normal: { bot: 900, trick: 1500, deal: 1500 },
  fast: { bot: 400, trick: 800, deal: 0 },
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
  /** Identifies the one wait for the safe point 'deal' that may still deal; "New game" voids it. */
  let dealWait: object | null = null;
  /** The deal being shown, with the time it ends by `deps.now()`; holding the end keeps a change from restarting it. */
  let showing: { hand: number; ms: number; endsAt: number } | null = null;
  let paused = false;
  let waitingForTap = false;
  /** When the page was hidden, by `deps.now()`; null while it is shown. */
  let hiddenAt: number | null = null;
  /** True while the safe point 'home' is pending; what the player asks for at Home waits until it settles. */
  let homeWaiting = false;
  let atHome: (() => void) | null = null;
  let homeWait: object | null = null;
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
    if (game.hand.phase !== 'gameOver') waitingForTap = true;
    if (deps.switchedAt === 'home') {
      screen = 'home';
      waitingForTap = false;
    } else if (deps.switchedAt === 'deal' && loaded.kind === 'ok' && game.hand.phase === 'handEnd') {
      // The deal "Next hand" was waiting for when the switch was made.
      try {
        game = applyAction(game, { type: 'continue' });
        persist();
        waitingForTap = false;
      } catch {
        // The saved game opens as it always does.
      }
    }
    if (screen === 'table' && game.hand.phase !== 'gameOver') deps.onGameStarted?.();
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
      paused,
      waitingForTap,
      thinking,
      cannotSave,
      botsFellBack: deps.bots.fellBack(),
      notice,
      showingDeal: showing === null ? null : { hand: showing.hand, ms: showing.ms },
    };
  }

  let snapshot = build();
  function publish(): void {
    snapshot = build();
    for (const listener of [...listeners]) listener();
  }

  /** Voids the pending timer and the waiting question; a question that is waiting is cancelled, not counted a miss. */
  function stop(): void {
    if (timer !== null) deps.timers.clear(timer);
    timer = null;
    pendingAsk = null;
    if (thinking !== null) deps.bots.cancel();
    thinking = null;
  }

  /** Every change cancels the pending timer, publishes, and then sets the next timer (at most one at a time). */
  function changed(): void {
    stop();
    publish();
    schedule();
  }

  const delays = (): { bot: number; trick: number; deal: number } =>
    deps.pace === 'off' || skipping ? { bot: 0, trick: 0, deal: 0 } : PACE[prefs.speed];

  /**
   * Starts showing the deal of the hand just dealt, if the player is watching, with no panel open and no tap awaited,
   * and the deal has a length. A game that has just ended deals no hand.
   */
  function beginDeal(): void {
    showing = null;
    if (game === null || paused || waitingForTap || game.hand.phase === 'gameOver') return;
    const ms = delays().deal;
    if (ms <= 0 || deps.reducedMotion() || deps.isHidden()) return;
    showing = { hand: viewFor(game, 0).handNumber, ms, endsAt: deps.now() + ms };
  }

  function schedule(): void {
    if (game === null || screen !== 'table' || dealing || paused || waitingForTap || deps.isHidden()) return;
    const phase = game.hand.phase;
    if (phase === 'handEnd' || phase === 'gameOver') {
      skipping = false;
      return;
    }
    if (showing !== null) {
      // Nobody is asked while the deal is shown; when it ends, play goes on as it does after any deal.
      timer = deps.timers.set(Math.max(0, showing.endsAt - deps.now()), () => {
        timer = null;
        showing = null;
        changed();
      });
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
  function step(state: GameState, action: Action, dealt = false): boolean {
    try {
      game = applyAction(state, action);
    } catch {
      return false;
    }
    if (dealt) beginDeal();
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
      pendingAsk = null;
      thinking = null;
      if (step(asked, answer)) return;
      // A computer player can never stop the game: an answer the engine refuses is replaced (spec 8.2).
      const first = viewFor(asked, seat).legal[0];
      if (first === undefined || !step(asked, first)) publish();
    });
  }

  const isLegal = (state: GameState, action: Action): boolean => {
    const wanted = JSON.stringify(action);
    return viewFor(state, 0).legal.some((legal) => JSON.stringify(legal) === wanted);
  };

  function run(actions: Action[]): void {
    if (game === null || screen !== 'table' || dealing || paused || waitingForTap || showing !== null) return;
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

  function startNewGame(): void {
    const seed = deps.fixedSeed !== null && !fixedSeedUsed ? deps.fixedSeed : deps.randomSeed();
    fixedSeedUsed = true;
    game = dealNewGame({ seed, settings: prefs.settings, human: 0 });
    screen = 'table';
    notice = null;
    skipping = false;
    paused = false;
    waitingForTap = false;
    dealing = false;
    dealWait = null;
    beginDeal();
    persist();
    changed();
    deps.onGameStarted?.();
  }

  function startContinue(): void {
    if (game === null) return;
    screen = 'table';
    paused = false;
    if (!waitingForTap) notice = null;
    changed();
    if (game.hand.phase !== 'gameOver') deps.onGameStarted?.();
  }

  /** Waits for a hook as nextHand and Home do: a hook that throws, or whose promise fails, counts as settled. */
  function whenSettled(where: 'home' | 'deal', then: () => void): void {
    let settled: Promise<void>;
    try {
      settled = Promise.resolve(deps.atSafePoint?.(where));
    } catch {
      settled = Promise.resolve();
    }
    void settled.then(then, then);
  }

  /** Called each time Home is shown. */
  function homeShown(): void {
    if (deps.atSafePoint === undefined) return;
    homeWaiting = true;
    atHome = null;
    const wait = {};
    homeWait = wait;
    whenSettled('home', () => {
      if (homeWait !== wait) return;
      homeWaiting = false;
      const request = atHome;
      atHome = null;
      if (request !== null && screen === 'home') request();
    });
  }

  /** At Home "New game" and "Continue game" wait for the safe point; anywhere else they act at once. */
  function whenHomeAllows(request: () => void): void {
    if (screen === 'home' && homeWaiting) atHome = request;
    else request();
  }

  schedule();
  if (screen === 'home') homeShown();
  deps.onVisibilityChange(() => {
    if (deps.isHidden()) {
      hiddenAt = deps.now();
      showing = null;
      changed();
      return;
    }
    const absence = hiddenAt === null ? 0 : deps.now() - hiddenAt;
    hiddenAt = null;
    if (absence > LONG_ABSENCE_MS && screen === 'table' && game !== null && game.hand.phase !== 'gameOver') {
      waitingForTap = true;
    }
    changed();
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    newGame: () => whenHomeAllows(startNewGame),
    continueGame: () => whenHomeAllows(startContinue),
    act: (action) => run([action]),
    actAll: (actions) => run(actions),
    nextHand() {
      if (game === null || screen !== 'table' || dealing || paused || game.hand.phase !== 'handEnd') return;
      waitingForTap = false;
      if (deps.atSafePoint === undefined) {
        step(game, { type: 'continue' }, true);
        return;
      }
      const wait = {};
      dealWait = wait;
      dealing = true;
      changed();
      whenSettled('deal', () => {
        if (dealWait !== wait) return; // "New game" came first.
        dealWait = null;
        dealing = false;
        // The rules may have changed meanwhile, which makes a new game object: deal from the one now held.
        if (game !== null && screen === 'table' && game.hand.phase === 'handEnd') {
          step(game, { type: 'continue' }, true);
        } else changed();
      });
    },
    skipToResult() {
      if (game === null || screen !== 'table' || dealing || paused || waitingForTap || showing !== null) return;
      const phase = game.hand.phase;
      if (viewFor(game, 0).sittingOut !== 0 || phase === 'handEnd' || phase === 'gameOver') return;
      skipping = true;
      changed();
    },
    carryOn() {
      if (!waitingForTap && notice === null) return;
      waitingForTap = false;
      notice = null;
      changed();
    },
    pause() {
      if (paused) return;
      paused = true;
      showing = null;
      changed();
    },
    endDeal() {
      if (showing === null) return;
      showing = null;
      changed();
    },
    resume() {
      if (!paused) return;
      paused = false;
      changed();
    },
    goHome() {
      const wasAtHome = screen === 'home';
      screen = 'home';
      paused = false;
      showing = null;
      skipping = false;
      if (game !== null && game.hand.phase === 'gameOver') {
        game = null;
        clearGame(deps.storage);
      }
      changed();
      if (!wasAtHome) homeShown();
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
    setLearn(learn) {
      prefs = { ...prefs, learn };
      try {
        savePrefs(deps.storage, prefs);
      } catch {
        cannotSave = true;
      }
      changed();
    },
  };
}
