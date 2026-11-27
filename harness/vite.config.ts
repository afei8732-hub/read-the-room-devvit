import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = process.cwd();

/**
 * Standalone harness: the real client app, mounted against a deterministic
 * in-memory API. Used by `npm run screenshots` to capture the PNGs in
 * screenshots/ without touching Reddit.
 */
export default defineConfig({
  root,
  plugins: [react()],
  build: {
    outDir: resolve(root, 'dist/harness'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: resolve(root, 'harness/index.html'),
    },
  },
});
