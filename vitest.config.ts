import { defineConfig } from 'vitest/config';

/**
 * Unit tests exercise the framework-independent business logic only.
 * No DOM, no Astro runtime, no browser globals — pure TypeScript.
 */
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
    clearMocks: true,
  },
});
