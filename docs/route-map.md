# The route map

`mountRouteMap` is the one-call start. It calls `createRouteMap`, makes the elements of the profile and shows the route.
Both return the same `RouteMap`.

```ts
const rm = mountRouteMap(element, { lib: maplibregl, data, profile: document.getElementById('profile') });
```

`mountRouteMap` takes every [option](#options) of `createRouteMap`, and `data`, `profile`, `placeholder` and `back` (see
[`show()`](#show)). `profile` may be an empty element, in which the library makes the profile's parts, or parts of your own. An
error is logged to the console, as there is no promise to catch.

## One map for many routes

```ts
import { createRouteMap } from '@tomvondracek/route-map';
import cs from '@tomvondracek/route-map/locales/cs';

const rm = createRouteMap(element, { lib: maplibregl, lazy: true, locale: cs, language: 'cs' });

await rm.show(route50, { placeholder, back, profile: { svg, hover, status, clearButton } });
await rm.show(route100); // the same map: no reload, no camera flight, the old line never shows
```

### Pages swapped without a reload

With Turbo, htmx, a router or tabs, keep the map alive while its page is away:

```ts
rm.park();               // the page goes: the map waits off-screen
rm.attach(newContainer); // it is back: no reload, no flash
await rm.show(data, { profile });
```

`park()` drops the profile, which belongs to the page that went. Call `show()` after `attach()` to have it again.

### A map of your own

Give a MapLibre map in place of an element, and the route is drawn on it:

```ts
const map = new maplibregl.Map({ container: 'map', style: styleUrl });
const rm = createRouteMap(map, { lib: maplibregl, features: { controls: false } });
await rm.show(data);
```

`destroy()` then takes the route off and leaves your map. `park()` and `attach()` do not move a map that is yours.

### Another map style

Switch to a dark style, say, on MapLibre's map. The route comes back by itself once the style has loaded:

```ts
rm.map?.setStyle('https://tiles.openfreemap.org/styles/dark');
```

## Options

| Option | Default | |
|---|---|---|
| `lib` | required | your MapLibre: `import * as maplibregl from 'maplibre-gl'`, or a function that loads it when the map is needed: see [A fast page](getting-started.md#a-fast-page) |
| `styleUrl` | OpenFreeMap Liberty | a MapLibre style, URL or object |
| `language` | `<html lang>`, else `en` | numbers, plurals and the map's labels: see [Languages](languages.md) |
| `locale` | English | the texts, MapLibre's and the library's |
| `format` | | hands the texts to another i18n library |
| `translator` | made from the three above | one made by `createTranslator`, to share |
| `labels` | names in the language | which text fields the map's labels use; `false` leaves the style's |
| `look` | `DEFAULT_ROUTE_LOOK` | [the route's look](styling.md#the-routes-look): widths, arrows, padding |
| `classes` | | [classes per part](styling.md#classes-per-part) |
| `render` | | [your own markup](styling.md#your-own-markup): `pin`, `popup`, `arrow`, `kmLabel` |
| `attrs`, `dismissTooltip` | `title` | [your own tooltips](elevation-profile.md#explanations) |
| `features` | all on | parts to switch off, below |
| `noteTypes` | | [which types are stops, cautions, the start](route-data.md#notes) |
| `maxPins` | `1000` | notes with a pin at most; the others are points drawn by the map, with their popups. For weak phones about 100 |
| `kmLabels` | `{ step: 10, every: 1 }` | a label every `step` km, only every `every`-th. The step grows on a route that would have over 100 |
| `climb` | `{ minGrade: 3.5, maxDrop: 10, minGain: 30 }` | [what counts as a climb](elevation-profile.md#what-counts-as-a-climb) |
| `steepWindow` | `0.2` | km over which the steepest gradient is measured |
| `lazy` | `false` | make the map only near the viewport; `{ rootMargin }` says how near (`300px`). MapLibre itself waits too only when `lib` is a function |
| `scrollIntoView` | `true` | bring the map into view when a note or a climb is shown on it |
| `mapOptions` | | anything else for `new Map()`; wins over the library's |
| `ids` | `layerIds()` | layer ids, with a prefix: `layerIds('ride-')` |
| `park` | `{ id: 'route-map-park' }` | the element in which parked maps wait |

`features` has `arrows`, `kmLabels`, `places`, `obstacles` (the map's labels make room for the pins and marks), `selection`
(picking a stretch), `dot` (on the map, under the profile's pointer), `popups` (without them the pins stay buttons, for a click of yours) and
`controls` (the zoom buttons):

```ts
createRouteMap(element, { lib: maplibregl, features: { arrows: false, places: false } });
```

Unless `mapOptions` says otherwise, the map uses MapLibre's cooperative gestures: a page scrolls over it, and it zooms with
Ctrl or ⌘ and the wheel, or two fingers.

## Methods

### show

`show(data, options?)` shows a route, the first or another. The promise resolves once it is drawn, or once another
`show()`, `park()` or `destroy()` came first. It rejects when it cannot be drawn; it never throws.

| Option | |
|---|---|
| `profile` | the profile's elements: `{ svg, hover, status, clearButton }`. Only `svg` is required: see [The elevation profile](elevation-profile.md) |
| `placeholder` | the element covering the map until the route is drawn; fade it by `data-rm-state` |
| `back` | a "whole route" button: shown while the map shows a part, a click frames the whole |

### The others

| Method | |
|---|---|
| `focusNote(index)` | shows note `data.notes[index]` up close, with its popup |
| `select(stretch, fit?)` | picks a stretch, `{ a: 10, b: 25 }` in km, or none (`null`). `fit`: `'stretch'` (default) frames it, `'whole'` the route, `null` leaves the camera |
| `fitWhole()` | frames the whole route and drops the stretch |
| `park()`, `attach(container)` | keep the map while its page is away, above |
| `destroy()` | takes the map down for good; a later `show()` rejects |
| `on(event, listener)` | listens; returns a function that stops it |

Read-only: `map` (MapLibre's map, `null` until it is made), `data`, `look`, `ids`, `translator`.

## Events

```ts
const stop = rm.on('select', (stretch) => console.log(stretch?.a, stretch?.b));
stop();
```

| Event | Given | When |
|---|---|---|
| `map` | `{ map, lib }` | the map exists, before the route is on it: add your own layers and markers |
| `style` | the map | the style has loaded (again), the route's layers are on it |
| `route` | the data | a route is being shown |
| `live` | the data | the route is drawn |
| `error` | the error | the map or the route cannot be shown |
| `hover` | km or `null` | the pointer moves on the profile |
| `select` | stretch or `null`, fit | the picked stretch changed; fit is `null` while it is being drawn |
| `arrows` | | arrows and km labels were placed again |
| `whole` | | the whole route is framed again |

## When it cannot be shown

No WebGL, MapLibre or a style that does not load, a blocked MapLibre worker, or a route without a line: the container gets
`data-rm-state="error"`, the `error` event says why, and `show()` rejects.

```ts
rm.show(data).catch(() => { fallback.hidden = false; });
```

If the map was only slow, `live` still follows. [Troubleshooting](troubleshooting.md) goes through the causes.
