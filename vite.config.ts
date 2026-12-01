import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// The app is served from a repository sub-path on GitHub Pages
// (https://<owner>.github.io/Stock-Investment-Diagnostic-Tool/), so the deploy
// workflow sets VITE_BASE_PATH to that sub-path. Local builds and the phone
// server keep the default root base.
const base = process.env.VITE_BASE_PATH || '/';

// https://vitejs.dev/config/
export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
});
