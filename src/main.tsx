// src/main.tsx
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { browserDeps } from './app/browser.ts';
import { createController } from './app/controller.ts';
import { App } from './ui/App.tsx';
import './ui/shell.css';
import './ui/table.css';

// The gate in index.html has already run. On a browser below the floor nothing here starts.
if (!window.__tooOld) {
  const controller = createController(browserDeps());
  const root = createRoot(document.getElementById('root')!);
  // Rendered at once, not later, so that a first screen that fails is reported while the gate's backstop still listens.
  flushSync(() => {
    root.render(
      <StrictMode>
        <App controller={controller} homeNotes={null} />
      </StrictMode>,
    );
  });
  // A first screen that failed has set __tooOld through the gate's backstop. Then the app has not started.
  if (!window.__tooOld) window.__appStarted = true;
}
