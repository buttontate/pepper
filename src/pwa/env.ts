// src/pwa/env.ts
// Reads the device once, then keeps the home-screen note current. The window arrives as an argument.
import { type InstallEnv, type InstallNote, installNote, isAndroid, isSafari } from './installNote.ts';

/** How long a browser is given to offer its own prompt before Android gets the written instruction. */
export const PROMPT_WAIT_MS = 3000;

/** The parts of window that are used here. */
export interface InstallWindow {
  navigator: { userAgent: string; maxTouchPoints: number; standalone?: boolean };
  matchMedia(query: string): { matches: boolean };
  addEventListener(type: string, listener: (event: Event) => void): void;
  setTimeout(handler: () => void, ms: number): unknown;
}

/** The event Chromium sends when the app can be installed. It is not in TypeScript's DOM library. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export function readEnv(win: InstallWindow): InstallEnv {
  const { userAgent, maxTouchPoints, standalone } = win.navigator;
  return {
    installed: win.matchMedia('(display-mode: standalone)').matches || standalone === true,
    canPrompt: false,
    appleEngine: standalone !== undefined,
    touch: maxTouchPoints > 1,
    safari: isSafari(userAgent),
    android: isAndroid(userAgent),
    waited: false,
  };
}

export interface InstallStore {
  getNote(): InstallNote;
  subscribe(listener: () => void): () => void;
  prompt(): void;
}

export function watchInstall(win: InstallWindow): InstallStore {
  let env = readEnv(win);
  let note = installNote(env);
  let kept: InstallPromptEvent | null = null;
  const listeners = new Set<() => void>();

  const update = (change: Partial<InstallEnv>): void => {
    env = { ...env, ...change };
    const next = installNote(env);
    if (next === note) return;
    note = next;
    for (const listener of [...listeners]) listener();
  };

  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    kept = event as InstallPromptEvent;
    update({ canPrompt: true });
  });
  win.addEventListener('appinstalled', () => {
    kept = null;
    update({ installed: true, canPrompt: false });
  });
  win.setTimeout(() => update({ waited: true }), PROMPT_WAIT_MS);

  return {
    getNote: () => note,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    prompt() {
      const event = kept;
      if (!event) return;
      kept = null;
      update({ canPrompt: false });
      event.prompt().catch(() => {});
    },
  };
}
