# Server rendering

The map needs a browser: MapLibre draws with WebGL. The rest of the package runs in Node 20 and later without a DOM.

| On the server | In the browser only |
|---|---|
| `routeSvg`, `profileSvg` | `mountRouteMap`, `createRouteMap`, `createStaticRouteMap` |
| `fromCoordinates`, `fromGeoJSON`, `compactRoute`, `fromGpx` with a [`parser`](route-data.md#from-a-gpx-file) | `createElevationProfile`, `loadMapLibre` |
| everything in `@tomvondracek/route-map/geometry` | |
| `createTranslator`, with a `language` | |

Importing is safe everywhere, so a component that makes the map only in the browser renders on the server as an empty box.

## The route before the map

Send the route as a picture. It is seen at once, also without JavaScript, and the map takes its place.

```ts
// the server
import { compactRoute, profileSvg, routeSvg } from '@tomvondracek/route-map';

const html = `
  <div id="map"><div id="placeholder">${routeSvg(data, { label: 'The route on a map' })}</div></div>
  <div id="profile">${profileSvg(data)}</div>
  <script type="application/json" id="data">${JSON.stringify(compactRoute(data)).replace(/</g, '\\u003c')}</script>`;
```

```css
#map { position: relative; height: 420px }
#placeholder { position: absolute; inset: 0; z-index: 1; box-sizing: border-box; padding: 40px; background: #eef0ea; transition: opacity .3s, visibility .3s }
#map[data-rm-state="live"] #placeholder { opacity: 0; visibility: hidden }
```

```ts
// the browser
mountRouteMap(document.getElementById('map')!, {
  lib: maplibregl,
  data: JSON.parse(document.getElementById('data')!.textContent!),
  profile: document.getElementById('profile'),
  placeholder: document.getElementById('placeholder'),
});
```

The placeholder's padding must be the map's `look.padding`, 40 px by default: the picture then lies exactly where the map draws
the line. `compactRoute` halves the data without a visible difference. The `.replace()` keeps a `</script>` in the data from ending the script.

| Function | Options |
|---|---|
| `routeSvg(data, options?)` | `label`: the name for screen readers, which skip the picture without one. `look`: the same as the map's |
| `profileSvg(data, options?)` | `label`, `height` (110 px). An empty string for a route without heights |

The pictures have the line and the heights, without pins, arrows or labels. What comes from the data is escaped, and there is no
inline style or script, so a strict Content-Security-Policy allows them. They also suit lists of routes.

## Things to mind

- Pass `language`. A server cannot read `<html lang>`, and its English would differ from the browser's text.
- `RouteData` is plain JSON: compute it once on the server, and the browser needs no GPX parser.
- A framework component is not part of the package: [In React](getting-started.md#in-react) shows one.
