import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { defineConfig } from 'vite';

// MapLibre 6 is an ES module that finds its worker beside itself (maplibre-gl-worker.mjs): served from node_modules as
// it is. MapLibre 5 is a UMD file with its worker inlined: Vite pre-bundles it, which gives it its ES exports (served as
// it is, it exports nothing). CI runs the e2e tests on both (the `compat` job).
const require = createRequire(import.meta.url);
const mapLibreMajor = Number(JSON.parse(readFileSync(require.resolve('maplibre-gl/package.json'), 'utf8')).version.split('.')[0]);

/** The examples, served with the test fixtures at the root (/routes/…, /style.json, /fonts/…). */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [tailwindcss()],
  publicDir: '../test/fixtures',
  server: { fs: { allow: ['..'] } },
  optimizeDeps: mapLibreMajor >= 6 ? { exclude: ['maplibre-gl'] } : { include: ['maplibre-gl'] },
});
