import { defineConfig } from 'vitest/config';

// The site is served from the root of exhaustednormie.com, so asset URLs are
// absolute. That lets the flat per-mechanic pages (/tower, /gates) and the
// per-Short pages (/1, /2, ...) share one set of hashed files.
export default defineConfig({
  base: '/',
  build: {
    target: 'es2020',
    manifest: true,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 60,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
