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
  clean: true,
  // maplibre-gl is the host's: only its types are imported
  deps: { neverBundle: ['maplibre-gl'] },
  copy: [{ from: 'src/styles.css', to: 'dist' }],
});
