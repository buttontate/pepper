import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative, so the same build works from a folder (GitHub Pages) and from the root of a domain.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
});
