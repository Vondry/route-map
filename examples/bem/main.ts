/** The same parts with BEM class names. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { mountRouteMap, type RouteData } from '../../src/index';
import de from '../../src/locales/de';
import { styleUrl } from '../shared/env';

const data: RouteData = await (await fetch('/routes/route-200.json')).json();
const map = mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl,
  data,
  styleUrl: styleUrl(),
  locale: de,
  language: 'de',
  profile: document.getElementById('profile'),
  classes: {
    pin: 'ride-map__pin', 'km-label': 'ride-map__km', dot: 'ride-map__dot',
    'profile-hover': 'ride-profile__hover', 'profile-status': 'ride-profile__status', 'climb-button': 'ride-profile__climb',
    'figure-label': 'ride-profile__label', 'stretch-length-label': 'ride-profile__label',
  },
});
map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data } });
