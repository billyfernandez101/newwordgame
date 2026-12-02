import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base so the build works from any static host path (GitHub Pages subfolders included).
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
