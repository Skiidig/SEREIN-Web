// @ts-check
import { defineConfig } from 'astro/config';

/**
 * SEREIN — ASTAWORKS Commercial Concept 001.
 *
 * Static output only. No backend, database, authentication, analytics, or
 * server runtime infrastructure is authorized for Version 1 (PRD 15.3).
 *
 * Visual direction, typography, palette, imagery and motion remain gated by
 * G1 (asset feasibility) and G2 (Creative Specification). This configuration
 * intentionally contains no art-direction decisions.
 */
export default defineConfig({
  site: 'https://serein-alpha.vercel.app',
  output: 'static',
  build: {
    format: 'directory',
  },
  devToolbar: {
    enabled: false,
  },
  vite: {
    build: {
      // Keep the foundation inspectable while the visual layer is pending.
      cssMinify: true,
    },
  },
});
