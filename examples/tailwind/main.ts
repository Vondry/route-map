/** The same parts styled with Tailwind utilities through the `classes` map: no CSS of the library's but its behaviour. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import './style.css';
import { mountRouteMap, type Classes, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const classes: Classes = {
  pin: 'size-6 rounded-full border-2 border-white bg-slate-900 shadow data-[type=food]:bg-emerald-700 data-[type=caution]:rounded data-[type=caution]:bg-amber-400',
  'km-label': 'rounded bg-white/90 px-1.5 text-[11px] font-bold leading-4 shadow-sm',
  dot: 'block size-3.5 rounded-full border-[3px] border-white shadow',
  'profile-hover': 'h-6 text-sm text-slate-600',
  'profile-status': 'text-sm data-[state=empty]:text-slate-600',
  'profile-clear': 'ml-2 rounded px-1.5 hover:bg-slate-100',
  'climb-button': 'cursor-pointer underline underline-offset-2 aria-pressed:rounded aria-pressed:bg-slate-900 aria-pressed:px-1 aria-pressed:text-white aria-pressed:no-underline',
  'stretch-names': 'font-medium text-slate-900',
  'figure-label': 'hidden',
  'stretch-length-label': 'hidden',
};
const data: RouteData = await (await fetch('/routes/route-100.json')).json();
const map = mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl, data, styleUrl: styleUrl(), classes, profile: document.getElementById('profile'), language: 'en',
});
map.on('live', () => { document.body.dataset.state = 'ready'; });
Object.assign(window, { example: { map, data } });
