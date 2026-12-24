/**
 * The elevation profile beside a map of your own: the hover moves a dot on the map, a picked stretch is drawn on it and
 * framed. ?route=route-100&lang=de picks the route and the language (its locale pack).
 */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import {
  addRouteLayers, createElevationProfile, cssColor, createTranslator, paintSelection, pointAt, routeLook, type RouteData, type Stretch,
} from '../../src/index';
import { styleUrl } from '../shared/env';

const query = new URLSearchParams(location.search);
// only a pack that exists: the address must not choose what the page imports
const PACKS = { cs: () => import('../../src/locales/cs'), de: () => import('../../src/locales/de'), en: () => import('../../src/locales/en'), pl: () => import('../../src/locales/pl'), sk: () => import('../../src/locales/sk') };
const asked = query.get('lang') ?? 'cs';
const language = (asked in PACKS ? asked : 'cs') as keyof typeof PACKS;
const locale = (await PACKS[language]()).default;
document.documentElement.lang = language;
const data: RouteData = await (await fetch(`/routes/${query.get('route') ?? 'route-100'}.json`)).json();
const look = routeLook();
const bounds: [[number, number], [number, number]] = [[data.bbox[0], data.bbox[1]], [data.bbox[2], data.bbox[3]]];
const translator = createTranslator({ locale, language });

const map = new maplibregl.Map({ container: 'map', style: styleUrl(), bounds, fitBoundsOptions: { padding: look.padding }, locale, fadeDuration: 0 });
map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
const dot = document.createElement('span');
dot.setAttribute('data-part', 'dot');
dot.style.cssText = 'display:block;width:14px;height:14px;border-radius:50%;border:3px solid #fff';
dot.style.background = cssColor(data.color); // the route's data: a colour, never more CSS
dot.hidden = true;

const log: [string, unknown, unknown?][] = [];
let stretch: Stretch | null = null;
map.on('style.load', () => {
  addRouteLayers(map, data, look, { selection: true });
  paintSelection(map, data, look, stretch, null, { lib: maplibregl, bounds });
});

const profile = createElevationProfile(document.getElementById('profile') as unknown as SVGSVGElement, data, {
  translator,
  hover: document.getElementById('hover'),
  status: document.getElementById('status'),
  clearButton: document.getElementById('clear'),
  climbColor: look.selection.climbColor,
  ...(query.get('pointer') ? { pointer: query.get('pointer') as 'fine' | 'coarse' } : {}),
})!;
profile.on('hover', (km) => {
  log.push(['hover', km]);
  dot.hidden = km === null;
  if (km !== null) markerAt(km);
});
profile.on('select', (next, fit) => {
  log.push(['select', next, fit]);
  stretch = next;
  paintSelection(map, data, look, next, fit, { lib: maplibregl, bounds, duration: 0 });
});
const marker = new maplibregl.Marker({ element: dot });
const markerAt = (km: number) => marker.setLngLat(pointAt(data.line, km)).addTo(map);

map.once('idle', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, profile, data, log } });
