/** A static map for paper: drawn at print resolution, ready when its marks are placed, its picture copied on demand. */
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../../src/styles.css';
import { createStaticRouteMap, type RouteData } from '../../src/index';
import cs from '../../src/locales/cs';
import { styleUrl } from '../shared/env';

const query = new URLSearchParams(location.search);
const data: RouteData = await (await fetch(`/routes/${query.get('route') ?? 'route-200'}.json`)).json();
const sheet = document.getElementById('sheet')!;
const print = createStaticRouteMap(sheet, data, { lib: maplibregl, styleUrl: styleUrl(), locale: cs, language: 'cs', kmLabelRoom: 100 });

await print.ready();
document.body.dataset.state = 'ready';
document.getElementById('wider')!.addEventListener('click', async () => {
  document.body.dataset.state = 'loading';
  sheet.style.width = '700px';
  await print.refit();
  document.body.dataset.state = 'ready';
});
document.getElementById('copy')!.addEventListener('click', async () => {
  const blob = await print.snapshot();
  const img = Object.assign(new Image(), { src: URL.createObjectURL(blob!), alt: '' });
  await img.decode();
  URL.revokeObjectURL(img.src); // it is in the image now
  // the picture is the map's canvas alone: the data's credit goes under it
  const figure = document.createElement('figure');
  const caption = Object.assign(document.createElement('figcaption'), { textContent: sheet.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent ?? '' });
  figure.append(img, caption);
  document.body.append(figure);
  document.body.dataset.copied = String(blob!.size);
});
Object.assign(window, { example: { print, data } });
