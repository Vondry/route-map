/** The quick start: a GPX file, one call. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { fromGpx, mountRouteMap } from '../../src/index';
import { styleUrl } from '../shared/env';

const gpx = await (await fetch('/gpx/route-50.gpx')).text();
const data = fromGpx(gpx, { color: '#007942', waypointType: (w) => (w.sym === 'Restaurant' ? 'food' : 'info') });

const map = mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl, data, styleUrl: styleUrl(), profile: document.getElementById('profile'),
});

map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data } });
