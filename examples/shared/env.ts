const DEFAULT = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * What the example pages share. The map style is OpenFreeMap's when you browse the examples (`npm run dev`); the e2e
 * tests open them with `?style=/style.json`, which the dev server serves from test/fixtures (examples/vite.config.ts).
 * Only a file of this server: a link must not choose another one's.
 */
export const styleUrl = (): string => {
  const asked = new URLSearchParams(location.search).get('style');
  return asked && new URL(asked, location.href).origin === location.origin ? asked : DEFAULT;
};
