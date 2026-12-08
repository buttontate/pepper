// src/ui/backStack.test.ts
import { describe, expect, it, vi } from 'vitest';
import { createBackStack, type BackWindow } from './backStack.ts';

/** A window whose history is a plain list. `back()` is the person's back gesture. */
function fakeWindow(state: unknown = null) {
  const listeners = new Map<string, Set<() => void>>();
  const entries: unknown[] = [state];
  const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn());
  const win: BackWindow = {
    history: {
      get state() {
        return entries[entries.length - 1];
      },
      pushState: (data) => {
        entries.push(data);
      },
      go: (delta) => {
        entries.length += delta;
        fire('popstate');
      },
    },
    addEventListener: (type, fn) => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(fn));
    },
    removeEventListener: (type, fn) => {
      listeners.get(type)?.delete(fn);
    },
  };
  return { win, entries, touch: () => fire('pointerdown'), back: () => win.history.go(-1) };
}

describe('the back gesture (9.5)', () => {
  it('closes an open panel, then returns Home, then leaves the app', () => {
    const w = fakeWindow();
    const onBack = vi.fn();
    const stack = createBackStack(w.win, onBack);
    w.touch();
    stack.setDepth(1);
    stack.setDepth(2);
    expect(w.entries).toEqual([null, { pepper: 1 }, { pepper: 2 }]);
    w.back();
    expect(onBack).toHaveBeenCalledTimes(1);
    stack.setDepth(1);
    w.back();
    expect(onBack).toHaveBeenCalledTimes(2);
    stack.setDepth(0);
    expect(w.entries).toEqual([null]);
  });
  it('drops its entry when a panel is closed on the screen, without calling back', () => {
    const w = fakeWindow();
    const onBack = vi.fn();
    const stack = createBackStack(w.win, onBack);
    w.touch();
    stack.setDepth(2);
    stack.setDepth(1);
    expect(w.entries).toEqual([null, { pepper: 1 }]);
    expect(onBack).not.toHaveBeenCalled();
  });
  it('adds no entry until the person has touched the page', () => {
    const w = fakeWindow();
    const stack = createBackStack(w.win, vi.fn());
    stack.setDepth(1);
    expect(w.entries).toEqual([null]);
    w.touch();
    expect(w.entries).toEqual([null, { pepper: 1 }]);
  });
});
