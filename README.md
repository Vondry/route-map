# @tomvondracek/route-map

Route maps for [MapLibre GL JS](https://maplibre.org): the route line, arrows of the riding direction that never cover anything, km
labels, the places on the way, and an elevation profile on which a stretch can be picked and measured. For cycling, running, hiking.

![A route map with the stretch between two refreshment stops picked: it is drawn over the faded route, with its length, climbing, longest climb and steepest gradient under the elevation profile](https://raw.githubusercontent.com/Vondry/route-map/main/docs/example.jpg)

- **From a GPX file to a map in one call**, or GeoJSON, or JSON from your server.
- **Your look.** Unstyled markup: use CSS, Tailwind, BEM or elements of your own.
- **Your MapLibre.** Version 5 or 6, passed in. No other dependency, about 20 kB brotli, tree-shakeable.
- **A fast page.** MapLibre [can wait](https://github.com/Vondry/route-map/blob/main/docs/getting-started.md#a-fast-page) until the map comes near.
- **One map for the whole visit.** Switch routes and pages without a reload or a flash.
- **For everyone.** Mouse, touch and keyboard, screen readers, and packs in Czech, German, English, Polish and Slovak.
- **Paper and servers too.** A static map for print, and the route as SVG without a browser.

## Install

```sh
npm install @tomvondracek/route-map maplibre-gl
```

## Quick start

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

mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl,
  data: fromGpx(gpx, { color: '#007942' }),
  profile: document.getElementById('profile'),
});
```

```css
/* the look is yours: start with this */
#map { height: 420px }
[data-part="pin"] { width: 24px; height: 24px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #1b1f1a; cursor: pointer }
[data-part="km-label"] { padding: 1px 6px; border-radius: 4px; background: rgb(255 255 255 / .9); font: 700 11px/16px system-ui }
[data-part="dot"] { width: 14px; height: 14px; border: 3px solid #fff; border-radius: 50% }
[data-part="figure-label"], [data-part="stretch-length-label"] { display: none }
```

Building with Vite? MapLibre 6 needs [two more lines](https://github.com/Vondry/route-map/blob/main/docs/getting-started.md#building-with-vite).

The map comes from [OpenFreeMap](https://openfreemap.org) by default, without a key or cookies; `styleUrl` takes any MapLibre style.
Before you publish read [Privacy, credit and CSP](https://github.com/Vondry/route-map/blob/main/docs/privacy-and-csp.md).

## Documentation

- [Getting started](https://github.com/Vondry/route-map/blob/main/docs/getting-started.md), also in React
- [Route data](https://github.com/Vondry/route-map/blob/main/docs/route-data.md): GPX, GeoJSON, stops, cautions, places
- [The route map](https://github.com/Vondry/route-map/blob/main/docs/route-map.md): options, methods, events
- [The elevation profile](https://github.com/Vondry/route-map/blob/main/docs/elevation-profile.md)
- [Styling](https://github.com/Vondry/route-map/blob/main/docs/styling.md)
- [Languages](https://github.com/Vondry/route-map/blob/main/docs/languages.md)
- [Print and pictures](https://github.com/Vondry/route-map/blob/main/docs/static-map.md)
- [Server rendering](https://github.com/Vondry/route-map/blob/main/docs/server-rendering.md)
- [Building blocks](https://github.com/Vondry/route-map/blob/main/docs/building-blocks.md): layers, arrows and geometry on a map of your own
- [Troubleshooting](https://github.com/Vondry/route-map/blob/main/docs/troubleshooting.md)
- [Versions and stability](https://github.com/Vondry/route-map/blob/main/docs/stability.md)

The [`examples/`](https://github.com/Vondry/route-map/tree/main/examples) are pages to run and copy from. Changes are in the
[changelog](https://github.com/Vondry/route-map/blob/main/CHANGELOG.md).

## Which function do I need?

| | |
|---|---|
| `mountRouteMap` | a page with a route: everything, in one call |
| `createRouteMap` | several routes on one map, pages swapped without a reload, your own MapLibre map |
| `createStaticRouteMap` | a map for paper |
| `createElevationProfile` | the profile alone, or beside a map of your own |
| `routeSvg`, `profileSvg` | the route as a picture, made on a server |
| `addRouteLayers`, `addTrackMarkers`, … | your own composition |
| `@tomvondracek/route-map/geometry` | climbs, distances and positions, without a map |

## Contributing

See [CONTRIBUTING.md](https://github.com/Vondry/route-map/blob/main/CONTRIBUTING.md). Report a security problem privately, as
[SECURITY.md](https://github.com/Vondry/route-map/blob/main/SECURITY.md) says.

It was built for the cycling race [Zlaté kolo Vysočiny](https://zlatekolovysociny.cz).

## License

MIT © Tomas Vondracek. Map in the picture: OpenFreeMap © OpenMapTiles, data from OpenStreetMap. The test fixtures have Noto Sans glyphs
(SIL OFL 1.1) and place names © OpenStreetMap contributors (ODbL).
