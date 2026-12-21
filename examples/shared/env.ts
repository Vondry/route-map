/**
 * What the example pages share. The map style is OpenFreeMap's when you browse the examples (`npm run dev`); the e2e
 * tests open them with `?style=/__fixtures__/style.json`, which test/e2e/offline.ts serves from test/fixtures.
 */
export const styleUrl = (): string =>
  new URLSearchParams(location.search).get('style') ?? 'https://tiles.openfreemap.org/styles/liberty';
