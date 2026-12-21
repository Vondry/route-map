/**
 * What the example pages share. The map style is OpenFreeMap's when you browse the examples (`npm run dev`); the e2e
 * tests open them with `?style=/style.json`, which the dev server serves from test/fixtures (examples/vite.config.ts).
 */
export const styleUrl = (): string =>
  new URLSearchParams(location.search).get('style') ?? 'https://tiles.openfreemap.org/styles/liberty';
