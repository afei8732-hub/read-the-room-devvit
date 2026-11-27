import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const root = process.cwd();

/**
 * Two builds, one config:
 *  - `--mode client` bundles the two web views (splash + game) into dist/client
 *  - `--mode server` bundles the Hono app into a single CommonJS file for the
 *    Devvit runtime, leaving the platform packages external
 */
export default defineConfig(({ mode }) => {
  if (mode === 'server') {
    return {
      build: {
        target: 'node22',
        outDir: resolve(root, 'dist/server'),
        emptyOutDir: true,
        minify: false,
        sourcemap: true,
        ssr: resolve(root, 'src/server/index.ts'),
        rollupOptions: {
          external: [/^@devvit\//, /^node:/, 'node:async_hooks'],
          output: {
            entryFileNames: 'index.cjs',
            format: 'cjs',
          },
        },
      },
    };
  }

  return {
    root: resolve(root, 'src/client'),
    plugins: [react()],
    build: {
      target: 'es2022',
      outDir: resolve(root, 'dist/client'),
      emptyOutDir: true,
      sourcemap: true,
      rollupOptions: {
        input: {
          splash: resolve(root, 'src/client/splash.html'),
          game: resolve(root, 'src/client/game.html'),
        },
      },
    },
  };
});
