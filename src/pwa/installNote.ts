// src/pwa/installNote.ts
// Which "add to home screen" note fits the device (spec 9.1). Pure: the facts arrive as an argument.

export type InstallNote = 'none' | 'ios-safari' | 'ios-other' | 'mac-safari' | 'prompt' | 'android-menu';

/** Seven facts about what the device can do. */
export interface InstallEnv {
  /** The app is already running from the home screen or the Dock. */
  installed: boolean;
  /** The browser has offered its own prompt, and it has not been used yet. */
  canPrompt: boolean;
  /** navigator.standalone exists: every browser on iPhone and iPad, and Safari 17 or later on a Mac. */
  appleEngine: boolean;
  /** More than one touch point. An iPad calls itself a Mac, but a Mac has no touch screen. */
  touch: boolean;
  /** The user agent is Safari's own, not another browser's and not a page opened inside another app. */
  safari: boolean;
  /** The user agent names Android. */
  android: boolean;
  /** The browser has had time to offer its prompt. */
  waited: boolean;
}

export function installNote(env: InstallEnv): InstallNote {
  if (env.installed) return 'none';
  if (env.canPrompt) return 'prompt';
  if (env.appleEngine && env.touch) return env.safari ? 'ios-safari' : 'ios-other';
  if (env.appleEngine && env.safari) return 'mac-safari';
  if (env.android && env.waited) return 'android-menu';
  return 'none';
}

export const NOTE_TEXT: Record<'ios-safari' | 'ios-other' | 'mac-safari' | 'android-menu', string> = {
  'ios-safari':
    'Tap Share, then Add to Home Screen (you may need to scroll, or tap View More). If you cannot see Share, first tap the menu button beside the address bar. If there is an Open as Web App switch, make sure it is on. Then open Pepper from its icon once while you are still online. Do this before you start a game: a game begun in Safari stays in Safari, and Safari can delete it after a week.',
  'ios-other': 'Tap Share, then Add to Home Screen. If it is not offered, open this page in Safari.',
  'mac-safari': 'To keep your game, choose File, then Add to Dock. Safari can delete a game left in a tab for a week.',
  'android-menu': 'Open the browser menu and choose Install app or Add to Home screen.',
};

export const PROMPT_LABEL = 'Add to home screen';

/** No capability separates Safari from the other browsers on an iPhone, so here the name is read. */
export function isSafari(userAgent: string): boolean {
  if (!/Version\/\d/.test(userAgent) || !/Safari\/\d/.test(userAgent)) return false;
  return !/Chrome\/|Chromium\/|CriOS\/|FxiOS\/|EdgiOS\/|Edg\/|OPR\/|OPiOS\/|OPT\/|DuckDuckGo\/|GSA\/|Android/.test(
    userAgent,
  );
}

export function isAndroid(userAgent: string): boolean {
  return userAgent.includes('Android');
}

/** Firefox on iPhone and iPad says FxiOS, so it is not Firefox here. */
export function isFirefox(userAgent: string): boolean {
  return /Firefox\/\d/.test(userAgent);
}
