import { isFirefox } from './installNote.ts';

export type PersistResult = 'granted' | 'denied' | 'skipped' | 'unavailable';

export interface PersistNavigator {
  readonly userAgent: string;
  readonly storage?: {
    persisted?: () => Promise<boolean>;
    persist?: () => Promise<boolean>;
  };
}

/**
 * Asks the browser to keep the app's storage (the saved game) from being
 * cleared. Never rejects and never throws: a game must start whatever the
 * browser says. Firefox is skipped because it would show a permission prompt.
 */
export async function askToPersist(nav: PersistNavigator): Promise<PersistResult> {
  try {
    if (isFirefox(nav.userAgent)) return 'skipped';
    const storage = nav.storage;
    if (!storage || typeof storage.persisted !== 'function' || typeof storage.persist !== 'function') {
      return 'unavailable';
    }
    if (await storage.persisted()) return 'granted';
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}
