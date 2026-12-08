import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMPT_WAIT_MS, readEnv, watchInstall } from './env.ts';

// The same user agents as in installNote.test.ts.
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Mobile Safari/537.36';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';

function fakeWindow(given: {
  userAgent: string;
  touchPoints?: number;
  standalone?: boolean;
  displayStandalone?: boolean;
}) {
  const handlers = new Map<string, (event: Event) => void>();
  return {
    navigator: { userAgent: given.userAgent, maxTouchPoints: given.touchPoints ?? 0, standalone: given.standalone },
    matchMedia: (query: string) => ({
      matches: query === '(display-mode: standalone)' && given.displayStandalone === true,
    }),
    addEventListener: (type: string, listener: (event: Event) => void) => void handlers.set(type, listener),
    setTimeout: (handler: () => void, ms: number) => setTimeout(handler, ms),
    /** Sends an event the way the browser would. */
    send(type: string, event: object = {}) {
      handlers.get(type)?.(event as Event);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('readEnv', () => {
  it('an iPad that calls itself a Mac is known by its touch screen (9.1)', () => {
    const env = readEnv(fakeWindow({ userAgent: MAC_SAFARI, touchPoints: 5, standalone: false }));
    expect(env).toMatchObject({ appleEngine: true, touch: true, safari: true, installed: false });
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI, touchPoints: 5, standalone: false })).getNote()).toBe(
      'ios-safari',
    );
  });

  it('a Mac with Safari 17 or later has navigator.standalone and no touch screen', () => {
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI, standalone: false })).getNote()).toBe('mac-safari');
  });

  it('a Mac with an older Safari has no navigator.standalone and no Add to Dock, so no note', () => {
    expect(watchInstall(fakeWindow({ userAgent: MAC_SAFARI })).getNote()).toBe('none');
  });

  it('an iPhone in Safari gets the Safari note, and nothing once it runs from the home screen (9.1)', () => {
    expect(watchInstall(fakeWindow({ userAgent: IPHONE, touchPoints: 5, standalone: false })).getNote()).toBe(
      'ios-safari',
    );
    expect(watchInstall(fakeWindow({ userAgent: IPHONE, touchPoints: 5, standalone: true })).getNote()).toBe('none');
  });

  it('an installed app on Android or a computer is known by its display mode (9.1)', () => {
    const store = watchInstall(fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5, displayStandalone: true }));
    vi.advanceTimersByTime(PROMPT_WAIT_MS);
    expect(store.getNote()).toBe('none');
  });
});

describe('watchInstall', () => {
  it("offers the browser's own prompt when there is one, keeps the browser's banner away, and opens it once (9.1)", () => {
    const win = fakeWindow({ userAgent: DESKTOP_CHROME });
    const store = watchInstall(win);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.getNote()).toBe('none');

    const event = { preventDefault: vi.fn(), prompt: vi.fn(async () => undefined) };
    win.send('beforeinstallprompt', event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(store.getNote()).toBe('prompt');
    expect(listener).toHaveBeenCalledTimes(1);

    store.prompt();
    store.prompt();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(store.getNote()).toBe('none');
  });

  it('Android gets the written instruction only after the browser has had time to offer its prompt (9.1)', () => {
    const win = fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5 });
    const store = watchInstall(win);
    expect(store.getNote()).toBe('none');
    vi.advanceTimersByTime(PROMPT_WAIT_MS - 1);
    expect(store.getNote()).toBe('none');
    vi.advanceTimersByTime(1);
    expect(store.getNote()).toBe('android-menu');
    win.send('beforeinstallprompt', { preventDefault: () => {}, prompt: async () => undefined });
    expect(store.getNote()).toBe('prompt');
  });

  it('the note goes away as soon as the app is installed', () => {
    const win = fakeWindow({ userAgent: ANDROID_CHROME, touchPoints: 5 });
    const store = watchInstall(win);
    vi.advanceTimersByTime(PROMPT_WAIT_MS);
    win.send('appinstalled');
    expect(store.getNote()).toBe('none');
  });

  it('a prompt that fails to open is not an error', async () => {
    const win = fakeWindow({ userAgent: DESKTOP_CHROME });
    const store = watchInstall(win);
    win.send('beforeinstallprompt', {
      preventDefault: () => {},
      prompt: () => Promise.reject(new Error('no gesture')),
    });
    store.prompt();
    await vi.runAllTimersAsync();
    expect(store.getNote()).toBe('none');
  });
});
