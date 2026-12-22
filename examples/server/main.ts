/**
 * The page comes from the server with the route and its profile drawn as SVG (examples/vite.config.ts fills them in): seen
 * at once, also without JavaScript. The map and the live profile take their place.
 */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { mountRouteMap, pointAt, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const data: RouteData = JSON.parse(document.getElementById('data')!.textContent!);
const map = mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl, data, styleUrl: styleUrl(), language: 'en',
  profile: document.getElementById('profile'), placeholder: document.getElementById('placeholder'),
});

map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data, pointAt } });
