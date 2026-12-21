import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { styleUrl } from '../shared/env';

const map = new maplibregl.Map({
  container: 'map',
  style: styleUrl(),
  center: [16.124199, 49.322827],
  zoom: 11,
});
map.once('idle', () => { document.body.dataset.state = 'ready'; });
