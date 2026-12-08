// src/globals.d.ts
/** The app's version, set by the build (vite.config.ts). */
declare const __APP_VERSION__: string;

interface Window {
  /** Set by the gate in index.html when the browser is below the supported floor, or when the app failed to start. */
  __tooOld?: boolean;
  /** Set by main.tsx once the first screen is up. */
  __appStarted?: boolean;
  /** Set as the first statement of main.tsx's body: the app's module was read and its imports evaluated. */
  __appRan?: boolean;
  /** The gate's own way to show the "too old" line, for main.tsx when its first screen fails. */
  __showTooOld?: () => void;
}
