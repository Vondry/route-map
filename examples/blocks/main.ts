/**
 * The building blocks on their own: a map of your making, the route's layers, its place names, the arrows and km labels,
 * and the obstacles that keep the map's labels clear of them. ?route=route-200&w=374&h=359 picks the route and the size.
 */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { addPlaces, addRouteLayers, addTrackMarkers, localiseLabels, obstacles, routeLook, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const query = new URLSearchParams(location.search);
const box = document.getElementById('map')!;
if (query.get('w')) box.style.setProperty('--w', `${query.get('w')}px`);
if (query.get('h')) box.style.setProperty('--h', `${query.get('h')}px`);

const data: RouteData = await (await fetch(`/routes/${query.get('route') ?? 'route-50'}.json`)).json();
const look = routeLook();
const map = new maplibregl.Map({
  container: box,
  style: styleUrl(),
  bounds: [[data.bbox[0], data.bbox[1]], [data.bbox[2], data.bbox[3]]],
  fitBoundsOptions: { padding: look.padding },
  attributionControl: false,
  fadeDuration: 0,
});

map.on('style.load', () => {
  localiseLabels(map, query.get('lang') ?? 'cs');
  addRouteLayers(map, data, look, { selection: true });
  addPlaces(map, data, look);
  obstacles(map);
});
// the pins first: the km labels and arrows keep clear of them
for (const note of data.notes) {
  if (note.lat == null || note.lng == null) continue;
  const pin = Object.assign(document.createElement('button'), { className: 'pin', textContent: note.type[0]!.toUpperCase() });
  new maplibregl.Marker({ element: pin }).setLngLat([note.lng, note.lat]).addTo(map);
}

let draws = 0;
const track = addTrackMarkers(map, data, maplibregl, {
  look,
  onDraw: () => {
    obstacles(map);
    draws += 1;
    // ready once the map's labels have made room for the marks (the next 'idle')
    map.once('idle', () => { document.body.dataset.draws = String(draws); document.body.dataset.state = 'ready'; });
  },
});

Object.assign(window, { example: { map, track, data } });
