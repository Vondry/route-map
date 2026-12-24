# Building blocks

What the route map is made of, for a MapLibre map you compose yourself. If you only want the route on a map you already have, give
that map to [`createRouteMap`](route-map.md#a-map-of-your-own) instead.

```ts
import * as maplibregl from 'maplibre-gl';
import {
  addPlaces, addRouteLayers, addTrackMarkers, DEFAULT_STYLE_URL, localiseLabels, obstacles, routeLook,
} from '@tomvondracek/route-map';

const look = routeLook({ lineWidth: 6 });
const map = new maplibregl.Map({ container: 'map', style: DEFAULT_STYLE_URL, bounds: data.bbox, fitBoundsOptions: { padding: look.padding } });

map.on('style.load', () => {
  localiseLabels(map, 'en');
  addRouteLayers(map, data, look, { selection: true });
  addPlaces(map, data, look);
});
// add your pins first: the arrows and km labels keep clear of them
const track = addTrackMarkers(map, data, maplibregl, { look, onDraw: () => obstacles(map) });
```

## On the map

Call those that add layers at `style.load`, and again after a change of style.

| Function | |
|---|---|
| `addRouteLayers(map, data, look, options?)` | the route, its casing and cautions. Options: `ids`, `beforeId` (under this layer), `alwaysCautions` (for a map that will show other routes), `selection` (the layers of a picked stretch) |
| `setRouteData(map, data, ids?)` | another route on the same layers |
| `setRouteVisible(map, visible, ids?, look?)` | the route transparent, or back |
| `removeRouteLayers(map, ids?)` | takes everything off |
| `addPlaces(map, data, look, options?)` | place names; again for another route |
| `addSelectionLayers(map, data, look, options?)` | the layers of a stretch alone |
| `addTrackMarkers(map, data, lib, options)` | arrows and km labels: returns `settled()`, `arrows()`, `remove()` |
| `obstacles(map, options?)` | the map's own labels make room for the HTML markers and controls. Call it when markers have moved: `onDraw` |
| `localiseLabels(map, language?, rule?)` | [the map's labels in a language](languages.md#the-maps-labels) |
| `foldCredit(map)` | the credit folded behind its ⓘ from the start |
| `routeSources(data)` | the route and cautions as GeoJSON |
| `layerIds(prefix?)` | the ids of layers and sources. A prefix lets two routes share a map |

`addTrackMarkers` needs `look`. Its other options: `arrows`, `kmLabels`, `kmStep` (10), `every` (1), `kmText`, `render`, `classes`,
`ids`, `onDraw`, and for the fine work `arrowSize` (18 px), `arrowRoom` (4), `arrowApart` (48), `kmGap` (8), `kmRoom` (2), `stagger`
(50 ms). A marker of yours with `data-yields` gives way to an arrow that has no other place.

## A picked stretch

```ts
const profile = createElevationProfile(svg, data, { hover, status, clearButton });
profile?.on('select', (stretch, fit) => {
  paintSelection(map, data, look, stretch, fit, { lib: maplibregl, bounds: data.bbox });
});
```

`paintSelection` needs `addRouteLayers(…, { selection: true })`, and returns `false` before the layers are there. Its options are
`lib`, `bounds` (what `'whole'` returns to), `ids`, `duration` (320 ms, 0 with reduced motion) and `maxZoom` (15).

## Geometry

`@tomvondracek/route-map/geometry` has no DOM and no MapLibre in it, about 2 kB:

```ts
import { longestClimb, pointAt, stretchMeter } from '@tomvondracek/route-map/geometry';

pointAt(data.line, 12.5);            // [lng, lat] at km 12.5

const measure = stretchMeter(data);  // null without heights
measure?.(10, 25);                   // { len, up, down, climb, max, maxFrom, maxTo }
```

| Function | |
|---|---|
| `pointAt(line, km)` | the position at a km |
| `slice(line, a, b)` | the line between two km |
| `indexAt(rows, value, column)` | the last row whose column is not over the value |
| `stretchMeter(data, options?)` | measures stretches: length, climbing, descent, longest climb, steepest gradient |
| `longestClimb(rows, rule?)` | the longest climb on rows of `[lng, lat, ele, km]` |
| `fitFrame(bbox, size?)` | the bounding box as a map frames it: `project()` and `percent()` place points in it |
| `simplify(points, tolerance)` | the indexes of the points to keep (Douglas–Peucker) |
| `arrowPlaces(data, count, options?)`, `arrowCount(data, zoom, arrows?)` | where arrows go, and how many |
| `pxPerKm(zoom, lat)` | the scale of a map |

Constants: `DEFAULT_CLIMB_RULE`, `DEFAULT_CLIMB_HYSTERESIS`, `DEFAULT_ARROW_SPACING`, `ARROW_TIERS`. `distanceKm(a, b)`, the
great-circle distance, is in `@tomvondracek/route-map/input`.

## Keeping a map alive

`parkElement(element)` moves an element off-screen at its size, `restoreElement(element)` undoes it, `isParked(element)` asks. This is
what `park()` and `attach()` do, for a map of your own.

## Loading MapLibre by URL

Without a bundler, or to load it only when a map comes:

```ts
import { loadMapLibre, mountRouteMap } from '@tomvondracek/route-map';

const lib = await loadMapLibre({ module: '/vendor/maplibre-gl.mjs', css: '/vendor/maplibre-gl.css' });
mountRouteMap(element, { lib, data });
```

To load it only once the map comes near, hand the call over as a function:

```ts
mountRouteMap(element, { lib: () => loadMapLibre({ module: '/vendor/maplibre-gl.mjs', css: '/vendor/maplibre-gl.css' }), lazy: true, data });
```

The map then comes sooner if the browser fetches the files in the background after the page has loaded. Your server must allow it to cache them
(`Cache-Control: max-age=…`), else they are downloaded twice:

```html
<link rel="prefetch" as="script" crossorigin href="/vendor/maplibre-gl.mjs">
<link rel="prefetch" as="script" crossorigin href="/vendor/maplibre-gl-worker.mjs">
```

`prefetchMapLibre({ module, css, worker })` adds such links for you once the page has loaded, unless the visitor saves data.

`loadMapLibre` loads MapLibre once per page, however often you call it. `worker` is the worker's URL, when the files were renamed or moved. This needs
MapLibre 6: version 5 has no ES module build, so import it through your bundler.

## Small helpers

`createTranslator`, `formatMessage` and `pageLanguage` for [texts](languages.md), `routeLook` and `DEFAULT_ROUTE_LOOK` for
[the look](styling.md#the-routes-look), and `emitter`, `h`, `asPart`, `srOnly` and `toElement`, with which the library makes its own
events and elements, for parts that match.
