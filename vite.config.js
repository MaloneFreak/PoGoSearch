import { defineConfig } from 'vite';
import { manifestVersionPlugin } from './scripts/manifestVersionPlugin.mjs';
import { serviceWorkerPlugin } from './scripts/serviceWorkerPlugin.mjs';

export default defineConfig({
  base: './',
  plugins: [manifestVersionPlugin(), serviceWorkerPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
