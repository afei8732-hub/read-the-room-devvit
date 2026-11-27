import { defineConfig } from 'vitest/config';

// Deliberately does not load the Devvit vite plugin: unit tests exercise pure
// modules (src/shared/*), so they must run without a Devvit runtime or CLI.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
  },
});
