/** A hiking trail, say: its own note types (huts are the stops, viewpoints are notes), emoji pins, km labels every 5 km. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { mountRouteMap, pointAt, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const base: RouteData = await (await fetch('/routes/route-50.json')).json();
const at = (km: number) => { const [lng, lat] = pointAt(base.line, km); return { lng, lat, km }; };
const data: RouteData = {
  ...base,
  notes: [
    { type: 'trailhead', title: 'Trailhead', ...at(0) },
    { type: 'hut', title: 'Mountain hut', place: 'Pyšel', ...at(16) },
    { type: 'hut', title: 'Second hut', ...at(33) },
    { type: 'viewpoint', title: 'Lookout', ...at(24) },
  ],
};
const icons: Record<string, string> = { trailhead: '🥾', hut: '🛖', viewpoint: '🔭' };
const map = mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl,
  data,
  styleUrl: styleUrl(),
  language: 'en',
  locale: { 'RouteMap.Note.hut': 'Hut', 'ElevationProfile.HintMouseStops': 'Drag along the profile, or click between two huts.' },
  noteTypes: { stops: ['hut'], start: 'trailhead', cautions: [] },
  kmLabels: { step: 5 },
  render: { pin: (note) => `<button>${icons[note.type] ?? '•'}</button>` },
  profile: document.getElementById('profile'),
});
map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data } });
