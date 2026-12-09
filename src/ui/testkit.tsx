// Support for the component tests: a controller that only records what it is asked.
import { act, render } from '@testing-library/react';
import { viewFor, type GameState } from '../engine/index.ts';
import type { Controller, Snapshot } from '../app/controller.ts';
import { DEFAULT_PREFS } from '../app/storage.ts';
import { App } from './App.tsx';

export type Call = [string, ...unknown[]];

export function fakeController(initial: Partial<Snapshot> = {}) {
  let snapshot: Snapshot = {
    screen: 'table',
    view: null,
    canContinue: true,
    prefs: DEFAULT_PREFS,
    paused: false,
    waitingForTap: false,
    thinking: null,
    cannotSave: false,
    botsFellBack: false,
    notice: null,
    showingDeal: null,
    ...initial,
  };
  const listeners = new Set<() => void>();
  const calls: Call[] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };
  const controller: Controller = {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    newGame: record('newGame'),
    continueGame: record('continueGame'),
    act: record('act'),
    actAll: record('actAll'),
    nextHand: record('nextHand'),
    skipToResult: record('skipToResult'),
    carryOn: record('carryOn'),
    pause: record('pause'),
    resume: record('resume'),
    goHome: record('goHome'),
    endDeal: record('endDeal'),
    setSettings: record('setSettings'),
    setSpeed: record('setSpeed'),
    setLearn: record('setLearn'),
  };
  return {
    controller,
    calls,
    /** The calls, without the `pause` and `resume` that every opening and closing of a panel causes. */
    sent: () => calls.filter(([name]) => name !== 'pause' && name !== 'resume'),
    set(patch: Partial<Snapshot>) {
      snapshot = { ...snapshot, ...patch };
      act(() => {
        for (const listener of [...listeners]) listener();
      });
    },
  };
}

/** Renders the app at the table on this game, as seat 0 sees it. */
export function renderTable(game: GameState, patch: Partial<Snapshot> = {}) {
  const fake = fakeController({ view: viewFor(game, 0), ...patch });
  render(<App controller={fake.controller} homeNotes={null} />);
  return fake;
}
