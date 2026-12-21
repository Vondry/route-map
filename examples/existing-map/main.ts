/** A map the host made itself (its own controls, layers, options): the route is drawn on it, no second map. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { createRouteMap, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const host = new maplibregl.Map({ container: 'map', style: styleUrl(), center: [16.12, 49.32], zoom: 9 });
host.addControl(new maplibregl.ScaleControl(), 'bottom-left');

const data: RouteData = await (await fetch('/routes/route-100.json')).json();
const rm = createRouteMap(host, { lib: maplibregl, features: { controls: false }, language: 'en' });
rm.on('live', () => { document.body.dataset.state = 'ready'; });
void rm.show(data);
Object.assign(window, { example: { rm, host, data } });
