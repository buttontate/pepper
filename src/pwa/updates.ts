// src/pwa/updates.ts
// Offline readiness, looking for a new version, and switching to it only at a safe point.
// The browser and the plugin arrive as arguments, so nothing here touches window, document or navigator.

/** The two places where a new version may take over (spec 9.3): Home, and the gap before the next hand is dealt. */
export type SafePoint = 'home' | 'deal';
/** Where the page that switches versions leaves its note for the page that loads next. */
export const SWITCHED_KEY = 'pepper:switched';
/** The parts of sessionStorage that are used here. */
export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export interface UpdatesState {
  /** A service worker is active for this app, so every file it needs is stored on the device. */
  readonly offlineReady: boolean;
  /** A newer version has been downloaded and is waiting for a safe point. */
  readonly updateReady: boolean;
}
/** The parts of a ServiceWorkerRegistration that are used here. */
export interface WorkerRegistration {
  readonly waiting: unknown;
  update(): Promise<unknown>;
}
/** The parts of navigator.serviceWorker that are used here. */
export interface WorkerContainer {
  readonly controller: unknown;
  readonly ready: Promise<unknown>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}
/** The parts of document that are used here. */
export interface PageDocument {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
}
/** The options of the plugin's registerSW that are used here. */
export interface RegisterOptions {
  onRegisteredSW?: (swUrl: string, registration: WorkerRegistration | undefined) => void;
  onNeedRefresh?: () => void;
  onNeedReload?: () => void;
  onRegisterError?: (error: unknown) => void;
}
export interface UpdatesDeps {
  /** registerSW from 'virtual:pwa-register'. It returns the function that tells a waiting worker to take over. */
  registerSW: (options: RegisterOptions) => () => Promise<void>;
  /** navigator.serviceWorker, or undefined where the browser has none. */
  container: WorkerContainer | undefined;
  doc: PageDocument;
  /** Reloads this page. */
  reload: () => void;
  /** Gives sessionStorage. A function, because where storage is blocked even reading the property can throw. */
  session: () => SessionStore;
}
export interface Updates {
  getState(): UpdatesState;
  subscribe(listener: () => void): () => void;
  /** Registers the service worker and starts watching. Call once, and only when the gate in index.html passed. */
  start(): void;
  /** Asks the browser to look for a new version. Never rejects. */
  checkForUpdate(): Promise<void>;
  /**
   * Call only at a safe point, saying which, and wait for it before letting the player go on.
   * Nothing waiting: resolves at once. A version waiting: activates it, leaves a note of `where` under SWITCHED_KEY,
   * and reloads this page; then it never resolves.
   * If the switch has not happened after `timeoutMs`, resolves, and the game goes on with the old version.
   */
  applyUpdateNow(where: SafePoint, timeoutMs?: number): Promise<void>;
}

export function createUpdates(deps: UpdatesDeps): Updates {
  let state: UpdatesState = { offlineReady: false, updateReady: false };
  const listeners = new Set<() => void>();
  let registration: WorkerRegistration | undefined;
  let activateWaiting: (() => Promise<void>) | undefined;
  /** Where this page asked for a switch, while it is waiting for the new worker to take control. */
  let askedAt: SafePoint | null = null;
  /** Another tab made the switch: this page still runs the old code. */
  let otherTabSwitched = false;
  let hasController = false;
  let reloaded = false;
  let pending: Promise<void> | null = null;
  let pendingTimer: ReturnType<typeof setTimeout> | undefined;

  function change(patch: Partial<UpdatesState>): void {
    const next = { ...state, ...patch };
    if (next.offlineReady === state.offlineReady && next.updateReady === state.updateReady) return;
    state = next;
    for (const listener of [...listeners]) listener();
  }

  function reloadOnce(where: SafePoint): void {
    if (reloaded) return;
    reloaded = true;
    clearTimeout(pendingTimer);
    try {
      deps.session().setItem(SWITCHED_KEY, where);
    } catch {
      // storage is blocked: the next page opens as on any other visit
    }
    deps.reload();
  }

  async function checkForUpdate(): Promise<void> {
    try {
      await registration?.update();
    } catch {
      // no connection, or the browser refused: the app plays on
    }
  }

  function start(): void {
    activateWaiting = deps.registerSW({
      onRegisteredSW: (_swUrl, registered) => {
        registration = registered;
        if (registered?.waiting) change({ updateReady: true });
        void checkForUpdate();
      },
      onNeedRefresh: () => change({ updateReady: true }),
      onNeedReload: () => {},
      onRegisterError: () => {},
    });
    const container = deps.container;
    if (!container) return;
    hasController = container.controller != null;
    container.addEventListener('controllerchange', () => {
      if (askedAt !== null) {
        reloadOnce(askedAt);
      } else if (hasController) {
        otherTabSwitched = true;
        change({ updateReady: true });
      } else {
        hasController = true;
      }
    });
    container.ready.then(
      () => change({ offlineReady: true }),
      () => {},
    );
    deps.doc.addEventListener('visibilitychange', () => {
      if (deps.doc.visibilityState === 'visible') void checkForUpdate();
    });
  }

  function applyUpdateNow(where: SafePoint, timeoutMs = 4000): Promise<void> {
    if (pending) {
      // A switch under way, still waiting for the new version: the page reloads at the latest safe point asked.
      if (askedAt !== null) askedAt = where;
      return pending;
    }
    if (otherTabSwitched) {
      reloadOnce(where);
      pending = new Promise<void>(() => {});
      return pending;
    }
    if (!registration?.waiting || !activateWaiting) return Promise.resolve();
    askedAt = where;
    activateWaiting().catch(() => {});
    pending = new Promise<void>((resolve) => {
      pendingTimer = setTimeout(() => {
        askedAt = null;
        pending = null;
        resolve();
      }, timeoutMs);
    });
    return pending;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start,
    checkForUpdate,
    applyUpdateNow,
  };
}

/**
 * Reads the note the last page left, and removes it. Gives null when there is none, when it is not a safe point,
 * and when storage cannot be read. Call once, when the app starts.
 */
export function takeSwitchedAt(session: () => SessionStore): SafePoint | null {
  try {
    const store = session();
    const note = store.getItem(SWITCHED_KEY);
    store.removeItem(SWITCHED_KEY);
    return note === 'home' || note === 'deal' ? note : null;
  } catch {
    return null;
  }
}
