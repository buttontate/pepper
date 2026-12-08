// src/main.tsx
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { browserDeps } from './app/browser.ts';
import { createController } from './app/controller.ts';
import { watchInstall } from './pwa/env.ts';
import { HomeNotes } from './pwa/HomeNotes.tsx';
import { askToPersist } from './pwa/persist.ts';
import { updates } from './pwa/register.ts';
import { takeSwitchedAt } from './pwa/updates.ts';
import { App } from './ui/App.tsx';
import './ui/shell.css';
import './ui/table.css';

// Tells the gate in index.html that the imports above were evaluated. If one of them threw, this is never set.
window.__appRan = true;

// Read by the browser tests, which must tell one build from the next without leaving the table.
document.documentElement.dataset.appVersion = __APP_VERSION__;

// The gate in index.html has already run. On a browser below the floor nothing here starts.
if (!window.__tooOld) {
  let started = false;
  let firstScreenFailed = false;
  try {
    const install = watchInstall(window);
    const controller = createController({
      ...browserDeps(),
      // Home, and the gap between two hands: the only places where a new version may take over (spec 9.3).
      atSafePoint: (where) => updates.applyUpdateNow(where),
      onGameStarted: () => void askToPersist(navigator),
      // Set when this page load is the reload that made such a switch. The player is then asked nothing.
      switchedAt: takeSwitchedAt(() => window.sessionStorage),
    });
    const root = createRoot(document.getElementById('root')!, {
      onUncaughtError: (error) => {
        // Before the app has started, a failure is the first screen's. After, it is reported as React does by default.
        if (started) reportError(error);
        else firstScreenFailed = true;
      },
    });
    // Rendered at once, not later, so that a first screen that fails is known before the app is called started.
    flushSync(() => {
      root.render(
        <StrictMode>
          <App controller={controller} homeNotes={<HomeNotes updates={updates} install={install} />} />
        </StrictMode>,
      );
    });
    if (!firstScreenFailed) {
      started = true;
      window.__appStarted = true;
      updates.start();
    }
  } catch (error) {
    if (started) throw error; // the app is up: this is no first-screen failure
    firstScreenFailed = true;
  }
  if (firstScreenFailed) window.__showTooOld?.();
}
