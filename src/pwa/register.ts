// The only file that imports the plugin's virtual module, so that everything else can be tested without the plugin.
import { registerSW } from 'virtual:pwa-register';
import { createUpdates } from './updates.ts';

export const updates = createUpdates({
  registerSW,
  container: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
  doc: document,
  reload: () => window.location.reload(),
  session: () => window.sessionStorage,
});
