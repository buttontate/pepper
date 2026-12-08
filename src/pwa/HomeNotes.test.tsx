// src/pwa/HomeNotes.test.tsx
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomeNotes } from './HomeNotes.tsx';
import { type InstallNote, NOTE_TEXT } from './installNote.ts';
import type { UpdatesState } from './updates.ts';

/** A store that the test can change, in the shape both of HomeNotes's props take. */
function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    set(next: T) {
      value = next;
      for (const listener of listeners) listener();
    },
  };
}

function setUp(note: InstallNote, state: UpdatesState = { offlineReady: false, updateReady: false }) {
  const updates = store(state);
  const install = store(note);
  const prompt = vi.fn();
  const { container } = render(
    <HomeNotes
      updates={{ getState: updates.get, subscribe: updates.subscribe }}
      install={{ getNote: install.get, subscribe: install.subscribe, prompt }}
    />,
  );
  return { updates, install, prompt, container };
}

describe('HomeNotes', () => {
  it('says "Ready to play offline" once that is true, and not before (9.2)', () => {
    const { updates } = setUp('none');
    expect(screen.queryByText('Ready to play offline')).toBeNull();
    act(() => updates.set({ offlineReady: true, updateReady: false }));
    expect(screen.getByText('Ready to play offline')).toBeVisible();
  });

  it.each(['ios-safari', 'ios-other', 'mac-safari', 'android-menu'] as const)(
    "shows the %s note in the spec's words (9.1)",
    (note) => {
      setUp(note);
      expect(screen.getByText(NOTE_TEXT[note])).toBeVisible();
      expect(screen.queryByRole('button')).toBeNull();
    },
  );

  it("offers one button that opens the browser's own prompt (9.1)", async () => {
    const { prompt } = setUp('prompt');
    await userEvent.click(screen.getByRole('button', { name: 'Add to home screen' }));
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it('shows nothing about the home screen when there is nothing to say, and never asks about an update (9.1, 9.3)', () => {
    const { container } = setUp('none', { offlineReady: false, updateReady: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('follows the note as it changes', () => {
    const { install } = setUp('none');
    act(() => install.set('android-menu'));
    expect(screen.getByText(NOTE_TEXT['android-menu'])).toBeVisible();
    act(() => install.set('none'));
    expect(screen.queryByText(NOTE_TEXT['android-menu'])).toBeNull();
  });
});
