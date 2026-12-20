import { defineConfig } from 'vite';
import { serviceWorkerPlugin } from './scripts/serviceWorkerPlugin.mjs';

export default defineConfig({
  base: './',
  plugins: [serviceWorkerPlugin()],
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
