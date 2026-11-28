import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

/**
 * The `devvit()` plugin builds both halves of the app with the settings the
 * Devvit runtime expects:
 *
 *  - the client lands in `dist/client` as `splash.html` / `game.html`
 *  - the server lands in `dist/server` as a self-contained `index.cjs` with
 *    every npm dependency inlined, because the runtime only provides the
 *    `@devvit/*` packages and Node builtins.
 *
 * Building the server with a hand-rolled config left `hono` external, which
 * made the worker fail to boot with "Cannot find module 'hono'".
 */
export default defineConfig({
  plugins: [react(), devvit()],
});
