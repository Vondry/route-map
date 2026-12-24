/**
 * A map far down the page. The page loads as if there were no map: the server's picture stands in its place, the profile
 * works, and MapLibre with its stylesheet is loaded once the map comes near. (Built by Vite, MapLibre 6 needs its worker's
 * address too: docs/getting-started.md, "A fast page".)
 */
import '../../src/styles.css';
import { mountRouteMap, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const data: RouteData = JSON.parse(document.getElementById('data')!.textContent!);
const map = mountRouteMap(document.getElementById('map')!, {
  lib: async () => (await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]))[0],
  lazy: true,
  data, styleUrl: styleUrl(), language: 'en',
  profile: document.getElementById('profile'), placeholder: document.getElementById('placeholder'),
});

map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data } });
