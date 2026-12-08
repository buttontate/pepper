import { describe, expect, it } from 'vitest';
import {
  type InstallEnv,
  installNote,
  isAndroid,
  isFirefox,
  isSafari,
  NOTE_TEXT,
  PROMPT_LABEL,
} from './installNote.ts';

const NOTHING: InstallEnv = {
  installed: false,
  canPrompt: false,
  appleEngine: false,
  touch: false,
  safari: false,
  android: false,
  waited: false,
};
const KEYS = Object.keys(NOTHING) as (keyof InstallEnv)[];
/** Every combination of the seven facts: 128 devices. */
const ALL: InstallEnv[] = Array.from({ length: 2 ** KEYS.length }, (_, bits) => {
  const env = { ...NOTHING };
  KEYS.forEach((key, index) => {
    env[key] = ((bits >> index) & 1) === 1;
  });
  return env;
});

// User agents copied from the device list of Playwright 1.65.2: iPhone 15, Desktop Safari, Pixel 7, Desktop Chrome, Desktop Edge, Desktop Firefox.
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Mobile Safari/537.36';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.8154.6 Safari/537.36';
const DESKTOP_EDGE = `${DESKTOP_CHROME} Edg/159.0.8154.6`;
const DESKTOP_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0';

describe('installNote (9.1)', () => {
  it.each<[string, Partial<InstallEnv>, string]>([
    [
      'Safari on an iPhone, or on an iPad that calls itself a Mac',
      { appleEngine: true, touch: true, safari: true },
      'ios-safari',
    ],
    ['another browser on an iPhone or iPad', { appleEngine: true, touch: true }, 'ios-other'],
    ['Safari 17 or later on a Mac', { appleEngine: true, safari: true }, 'mac-safari'],
    ['Safari on a Mac too old for Add to Dock', { safari: true }, 'none'],
    ['a browser that has offered its own prompt', { canPrompt: true }, 'prompt'],
    ['Android Chrome with its prompt', { canPrompt: true, android: true, waited: true }, 'prompt'],
    ['Android with no prompt, once it has had time to offer one', { android: true, waited: true }, 'android-menu'],
    ['Android in its first seconds', { android: true }, 'none'],
    ['Firefox on a computer', { waited: true }, 'none'],
    ['the home-screen app on an iPhone', { installed: true, appleEngine: true, touch: true, safari: true }, 'none'],
    ['the installed app on Android', { installed: true, android: true, waited: true, canPrompt: true }, 'none'],
  ])('%s', (_device, facts, expected) => {
    expect(installNote({ ...NOTHING, ...facts })).toBe(expected);
  });

  it('nothing is ever shown when the app already runs from the home screen (9.1)', () => {
    for (const env of ALL) if (env.installed) expect(installNote(env)).toBe('none');
  });

  it("a browser's own prompt wins over every written instruction", () => {
    for (const env of ALL) if (!env.installed && env.canPrompt) expect(installNote(env)).toBe('prompt');
  });

  it("the device is judged by what it can do: the iPhone and iPad notes need a touch screen and Apple's engine (9.1)", () => {
    for (const env of ALL) {
      const note = installNote(env);
      if (note === 'ios-safari' || note === 'ios-other') expect(env.appleEngine && env.touch).toBe(true);
      if (note === 'mac-safari') expect(env.appleEngine && !env.touch && env.safari).toBe(true);
      if (note === 'android-menu') expect(env.android && env.waited).toBe(true);
    }
  });
});

describe('the words (9.1)', () => {
  it("are the spec's, word for word", () => {
    expect(NOTE_TEXT['ios-safari']).toBe(
      'Tap Share, then Add to Home Screen (you may need to scroll, or tap View More). If you cannot see Share, first tap the menu button beside the address bar. If there is an Open as Web App switch, make sure it is on. Then open Pepper from its icon once while you are still online. Do this before you start a game: a game begun in Safari stays in Safari, and Safari can delete it after a week.',
    );
    expect(NOTE_TEXT['ios-other']).toBe(
      'Tap Share, then Add to Home Screen. If it is not offered, open this page in Safari.',
    );
    expect(NOTE_TEXT['mac-safari']).toBe(
      'To keep your game, choose File, then Add to Dock. Safari can delete a game left in a tab for a week.',
    );
    expect(NOTE_TEXT['android-menu']).toBe('Open the browser menu and choose Install app or Add to Home screen.');
    expect(PROMPT_LABEL).toBe('Add to home screen');
  });
});

describe('reading the user agent', () => {
  it('knows Safari from the browsers that only mention it', () => {
    expect(isSafari(IPHONE)).toBe(true);
    expect(isSafari(MAC_SAFARI)).toBe(true);
    for (const other of [ANDROID_CHROME, DESKTOP_CHROME, DESKTOP_EDGE, DESKTOP_FIREFOX])
      expect(isSafari(other)).toBe(false);
  });

  it('another browser on an iPhone puts its own name where Safari puts Version, or adds its name', () => {
    for (const token of ['CriOS/1', 'FxiOS/1']) expect(isSafari(IPHONE.replace('Version/27.2', token))).toBe(false);
    for (const token of ['EdgiOS/1', 'OPT/1', 'DuckDuckGo/1', 'GSA/1'])
      expect(isSafari(IPHONE.replace('Mobile/', `${token} Mobile/`))).toBe(false);
  });

  it('a page inside another app has neither Version nor Safari', () => {
    expect(isSafari(IPHONE.replace('Version/27.2 ', '').replace(' Safari/604.1', ''))).toBe(false);
  });

  it('knows Android and Firefox', () => {
    expect(isAndroid(ANDROID_CHROME)).toBe(true);
    expect(isAndroid(IPHONE)).toBe(false);
    expect(isFirefox(DESKTOP_FIREFOX)).toBe(true);
    expect(isFirefox(DESKTOP_CHROME)).toBe(false);
    expect(isFirefox(IPHONE.replace('Version/27.2', 'FxiOS/1'))).toBe(false);
  });
});
