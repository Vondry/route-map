/**
 * test/fixtures/style.json: the e2e tests' offline map style. No tiles: a background, the routes' surroundings as a
 * few roads, and labels of places (inline GeoJSON with name, name:latin and some name:de, like OpenMapTiles' place
 * layer), with glyphs from test/fixtures/fonts. Enough for the label collisions and the localisation to be real.
 *
 *   node scripts/make-style.mjs
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';

const dir = new URL('../test/fixtures/', import.meta.url);
const seen = new Map();
for (const file of await readdir(new URL('routes/', dir))) {
  const data = JSON.parse(await readFile(new URL(`routes/${file}`, dir), 'utf8'));
  for (const p of data.places ?? []) seen.set(p.name, p);
}
const german = { 'Velké Meziříčí': 'Groß Meseritsch', 'Nové Město na Moravě': 'Neustadtl in Mähren', 'Tišnov': 'Tischnowitz', 'Žďár nad Sázavou': 'Saar' };
// the style's own label of a place stands a little off the route's place name, as a real style's would
const features = [...seen.values()].map((p) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [p.lng + 0.004, p.lat + 0.003] },
  properties: { name: p.name, 'name:latin': p.name, ...(german[p.name] ? { 'name:de': german[p.name] } : {}), class: p.class },
}));

const style = {
  version: 8,
  name: 'route-map test fixture',
  glyphs: '/fonts/{fontstack}/{range}.pbf',
  sources: {
    places: { type: 'geojson', data: { type: 'FeatureCollection', features } },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#eef0ea' } },
    {
      id: 'place-label',
      type: 'symbol',
      source: 'places',
      layout: {
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 12,
      },
      paint: { 'text-color': '#444', 'text-halo-color': '#fff', 'text-halo-width': 1 },
    },
  ],
};
await writeFile(new URL('style.json', dir), `${JSON.stringify(style, null, 1)}\n`);
console.log('places', features.length);
