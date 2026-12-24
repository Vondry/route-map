/**
 * The high-level controller: one map for the whole visit. The distance buttons show another route on it, "another
 * page" parks it (as a soft navigation would) and "back to the route" puts it into the page again.
 */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { createRouteMap, type RouteData } from '../../src/index';
import { styleUrl } from '../shared/env';

const query = new URLSearchParams(location.search);
const load = async (name: string): Promise<RouteData> => (await fetch(`/routes/${name}.json`)).json();
const $ = (id: string) => document.getElementById(id)!;

const rm = createRouteMap($('map'), { lib: maplibregl, styleUrl: styleUrl(), language: 'en', mapOptions: { fadeDuration: 0 } });

const log: [string, unknown?][] = [];
rm.on('map', () => log.push(['map']));
rm.on('route', (data) => log.push(['route', data.length]));
rm.on('live', (data) => { log.push(['live', data.length]); document.body.dataset.state = 'ready'; });
rm.on('select', (stretch, fit) => log.push(['select', fit]));
rm.on('whole', () => log.push(['whole']));

let asked = 0;
async function show(name: string) {
  const mine = ++asked;
  document.body.dataset.state = 'loading';
  const data = await load(name);
  if (mine !== asked) return; // another route was asked for meanwhile: a slow answer must not replace it
  // the notes' texts are data: put in as text, never as markup
  $('notes').replaceChildren(...data.notes.map((n, i) => {
    const button = Object.assign(document.createElement('button'), { textContent: n.title || n.type });
    button.dataset.note = String(i);
    const li = document.createElement('li');
    li.append(button);
    return li;
  }));
  await rm.show(data, {
    placeholder: $('placeholder'),
    back: $('back'),
    profile: { svg: $('profile') as unknown as SVGSVGElement, hover: $('hover'), status: $('status'), clearButton: $('clear') },
  });
}

/** As above, for the page: the placeholder says when there is no map. */
const showOr = (name: string) => { show(name).catch((error: unknown) => { $('placeholder').textContent = `The map cannot be shown: ${String(error)}`; }); };

document.querySelectorAll<HTMLButtonElement>('[data-route]').forEach((b) => b.addEventListener('click', () => showOr(b.dataset.route!)));
$('notes').addEventListener('click', (e) => {
  const i = (e.target as HTMLElement).closest<HTMLElement>('[data-note]')?.dataset.note;
  if (i !== undefined) rm.focusNote(Number(i));
});
$('away').addEventListener('click', () => { rm.park(); $('page').hidden = true; });
$('return').addEventListener('click', () => { $('page').hidden = false; rm.attach($('map')); showOr(query.get('route') ?? 'route-50'); });

Object.assign(window, { example: { rm, log, show } });
showOr(query.get('route') ?? 'route-50');
