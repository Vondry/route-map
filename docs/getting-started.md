# Getting started

## Install

```sh
npm install @tomvondracek/route-map maplibre-gl
```

MapLibre GL JS 5 or 6 is a peer dependency: you install it and pass it in. The package is ES modules only.

## The first map

```html
<div id="map"></div>
<div id="profile"></div>
```

```ts
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@tomvondracek/route-map/styles.css';
import { fromGpx, mountRouteMap } from '@tomvondracek/route-map';

const gpx = await (await fetch('/my-route.gpx')).text();
const data = fromGpx(gpx, { color: '#007942' });

mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl,
  data,
  profile: document.getElementById('profile'),
});
```

This draws the route, arrows of the riding direction, km labels, the file's waypoints as pins, and the elevation profile
under the map. The map needs a height: without one MapLibre draws nothing.

### Building with Vite

MapLibre 6 looks for its worker beside itself, where a production build does not put it: the development server works, and the built page ends with
`Worker failed to load`. Say where it is before the first map:

```ts
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);
```

MapLibre 5 does not need it.

## The starter CSS

The library brings no look: `styles.css` holds behaviour only. Without CSS of yours a pin is an empty browser button and
the dot under the profile's pointer has no size. Copy this and change it:

```css
#map { height: 420px }

[data-part="pin"] { width: 24px; height: 24px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #1b1f1a; cursor: pointer }
[data-part="pin"][data-type="food"] { background: #b51108 }
[data-part="pin"][data-type="drink"] { background: #0a63a8 }
[data-part="pin"][data-type="caution"] { background: #ffce00; border-radius: 4px }

[data-part="km-label"] { padding: 1px 6px; border-radius: 4px; background: rgb(255 255 255 / .9); font: 700 11px/16px system-ui }
[data-part="dot"] { width: 14px; height: 14px; border: 3px solid #fff; border-radius: 50% }
[data-part="figure-label"], [data-part="stretch-length-label"] { display: none }
```

The last rule hides the captions of a picked stretch's figures ("climbing", "descent"): on one line the arrows and tooltips say
it. Show them when you lay the figures out as cards.

[Styling](styling.md) lists every part and shows classes (Tailwind, BEM) and markup of your own.

## A placeholder while the map loads

The container has `data-rm-state`: `loading`, then `live` once the route is drawn, or `error` when it cannot be. Put
anything over the map and fade it by that attribute:

```html
<div id="map"><div id="placeholder">Loading the map…</div></div>
```

```css
#map { position: relative }
#placeholder { position: absolute; inset: 0; z-index: 1; background: #eef0ea; transition: opacity .3s, visibility .3s }
#map[data-rm-state="live"] #placeholder { opacity: 0; visibility: hidden }
```

[Server rendering](server-rendering.md) puts a picture of the route there, exactly where the map will draw it.

## A fast page

MapLibre is large, some 340 kB with its worker. Imported at the top as above, the whole page waits for it, even with the map far down. Give
`lib` a function instead: with `lazy` MapLibre is loaded once the map comes near and the page itself has loaded.

```ts
import '@tomvondracek/route-map/styles.css';
import { mountRouteMap } from '@tomvondracek/route-map';

const lib = async () => {
  const [maplibregl, worker] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'), // Vite with MapLibre 6: the worker's address in the build
    import('maplibre-gl/dist/maplibre-gl.css'),
  ]);
  maplibregl.setWorkerUrl(worker.default);
  return maplibregl;
};

mountRouteMap(document.getElementById('map')!, {
  lib,
  lazy: true,
  data,
  profile: document.getElementById('profile'),
  placeholder: document.getElementById('placeholder'),
});
```

- The elevation profile works at once. A stretch picked before the map is there is on the map when it comes.
- Until then the visitor sees your [placeholder](#a-placeholder-while-the-map-loads), best [a picture of the route](server-rendering.md). Give both boxes
  their height in CSS, so that nothing on the page moves: `#map { height: 420px }`, `#profile { min-height: 170px }`.
- Keep `lazy` for a map at the top of the page too: the page is shown first, then the map is loaded.
- MapLibre's stylesheet now comes after yours. If you change its look (`.maplibregl-…`), use a more specific selector, or import the stylesheet at the top as
  before: it is 8 kB.
- If MapLibre cannot be downloaded, the placeholder and the profile stay, and the `error` event says why.

Without a bundler `lib: () => loadMapLibre({ … })` does the same: see [Loading MapLibre by URL](building-blocks.md#loading-maplibre-by-url).

## In React

There is no component to install. Make the map once the element is in the page, take it down when it leaves:

```jsx
'use client';
import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@tomvondracek/route-map/styles.css';
import { mountRouteMap } from '@tomvondracek/route-map';

export function RouteMap({ data, locale, language }) {
  const map = useRef(null);
  const profile = useRef(null);
  useEffect(() => {
    const rm = mountRouteMap(map.current, { lib: maplibregl, data, locale, language, profile: profile.current });
    return () => rm.destroy();
  }, [data, locale, language]);
  return <><div ref={map} style={{ height: 420 }} /><div ref={profile} /></>;
}
```

Keep `data` and `locale` the same objects between renders: new ones make the map again. To switch between routes without
that, keep one [`createRouteMap`](route-map.md#one-map-for-many-routes) and call `show()`. Other frameworks work the
same way: create in the hook that runs once the element exists, `destroy()` in the one that runs when it goes.

## Next

- Several routes on one map, or pages swapped without a reload: [The route map](route-map.md)
- Refreshment stops, dangerous stretches, places: [Route data](route-data.md)
- Before you publish: [Privacy, credit and CSP](privacy-and-csp.md)
