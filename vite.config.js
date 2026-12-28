import { defineConfig } from 'vite';
import { manifestVersionPlugin } from './scripts/manifestVersionPlugin.mjs';
import { ocrFilesPlugin } from './scripts/ocrFilesPlugin.mjs';
import { recoveryPlugin } from './scripts/recoveryPlugin.mjs';
import { serviceWorkerPlugin } from './scripts/serviceWorkerPlugin.mjs';

export default defineConfig({
  base: './',
  plugins: [manifestVersionPlugin(), recoveryPlugin(), ocrFilesPlugin(), serviceWorkerPlugin()],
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
