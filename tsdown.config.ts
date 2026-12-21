import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'geometry/index': 'src/geometry/index.ts',
    input: 'src/input.ts',
    ...Object.fromEntries(['cs', 'de', 'en', 'pl', 'sk'].map((lang) => [`locales/${lang}`, `src/locales/${lang}.ts`])),
  },
  format: 'esm',
  target: 'es2020',
  platform: 'browser',
  dts: true,
  // one file per module: a bundler can split the library as finely as the sources (a page that only loads MapLibre
  // gets the loader, not the whole route map)
  unbundle: true,
  clean: true,
  // maplibre-gl is the host's: only its types are imported
  deps: { neverBundle: ['maplibre-gl', 'geojson', /^@types\//] },
  copy: [{ from: 'src/styles.css', to: 'dist' }],
});
