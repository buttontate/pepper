// src/globals.d.ts
/** The app's version, set by the build (vite.config.ts). */
declare const __APP_VERSION__: string;

interface Window {
  /** Set by the gate in index.html when the browser is below the supported floor, or when the app failed to start. */
  __tooOld?: boolean;
  /** Set by main.tsx once the first screen is up. From then on the gate's backstop stays quiet. */
  __appStarted?: boolean;
}
