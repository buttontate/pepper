import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browserDeps } from './app/browser.ts';
import { createController } from './app/controller.ts';
import { App } from './ui/App.tsx';
import './ui/shell.css';
import './ui/table.css';

const controller = createController(browserDeps());
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App controller={controller} homeNotes={null} />
  </StrictMode>,
);
