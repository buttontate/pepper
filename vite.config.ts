import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// The green of the table: the page background in src/ui/shell.css, the icons, and the launch screen.
const GREEN = '#0b5d3b';

export default defineConfig({
  // Relative, so the same build works from a folder (GitHub Pages) and from the root of a domain.
  base: './',
  plugins: [
    react(),
    VitePWA({
      strategies: 'generateSW',
      // A new version downloads and then waits. src/pwa/updates.ts decides when to switch.
      registerType: 'prompt',
      // Nothing is added to index.html. Only src/pwa/register.ts registers the worker, and only when the gate passed.
      injectRegister: false,
      // The icons are listed once, by workbox.globPatterns below.
      includeManifestIcons: false,
      manifest: {
        name: 'Pepper',
        short_name: 'Pepper',
        description: 'Pepper, the bid-euchre card game, against three computer players.',
        // Relative to the manifest, so they follow the folder the app is served from. No "id" on purpose.
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: GREEN,
        background_color: GREEN,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'pepper',
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: false,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: {
    // The floor of spec section 3. Keep in step with .browserslistrc and with the gate in index.html.
    target: ['chrome100', 'edge100', 'firefox115', 'safari15.4', 'ios15.4'],
  },
  worker: { format: 'es' },
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? pkg.version) },
});
