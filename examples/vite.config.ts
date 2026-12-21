import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

/** The examples, served with the test fixtures at the root (/routes/…, /style.json, /fonts/…). */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [tailwindcss()],
  publicDir: '../test/fixtures',
  server: { fs: { allow: ['..'] } },
  // MapLibre's ES build finds its worker beside itself (maplibre-gl-worker.mjs): served from node_modules as it is
  optimizeDeps: { exclude: ['maplibre-gl'] },
});
