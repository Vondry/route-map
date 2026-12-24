# Troubleshooting

The reason is in the console with `mountRouteMap`, and in the rejection of `show()` and the `error` event with `createRouteMap`.

| What you see | Why, and what to do |
|---|---|
| Nothing at all | The map's element has no height. Give it one: `#map { height: 420px }` |
| Controls and credit look broken | MapLibre's stylesheet is missing: `import 'maplibre-gl/dist/maplibre-gl.css'` |
| Pins are empty buttons, no dot under the pointer | The look is yours: copy [the starter CSS](getting-started.md#the-starter-css) |
| No elevation profile | The route has no heights: `data.profile` is empty |
| The profile shows heights, but no stretch can be picked | `hover`, `status` and `clearButton` are all needed: see [its elements](elevation-profile.md#its-elements) |
| Place names are missing, or an error about a font | `look.places.font` and `townFont` must be fonts your style serves. The defaults are Noto Sans |
| The map is slow to drag | Hundreds of pins are fine, thousands are not: see [notes](route-data.md#notes) |
| The placeholder never goes | It is yours to fade: see [the CSS](getting-started.md#a-placeholder-while-the-map-loads) |
| The page scrolls, the map does not zoom | Ctrl or ⌘ with the wheel, or two fingers. `mapOptions: { cooperativeGestures: false }` turns that off |

## Errors

| Message | Why, and what to do |
|---|---|
| `a route needs at least two points` | The file has no track or route, or no valid positions |
| `not a valid GPX file` | The text is not XML. Often it is an error page: check the response before you read it |
| `the map style did not load` | The style's address is wrong, its server is down, or `connect-src` blocks it |
| `Worker failed to load` | MapLibre 6 does not find its worker in your build. With Vite: `import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'` and `maplibregl.setWorkerUrl(workerUrl)` before the first map |
| `MapLibre did not load`, `lib did not give MapLibre GL JS`, `Failed to fetch dynamically imported module` | The [function given as `lib`](getting-started.md#a-fast-page) failed: check the address it loads and `script-src`. The next `show()` calls it again |
| `MapLibre's worker has not answered in 15 s` | Usually `worker-src` of the [Content-Security-Policy](privacy-and-csp.md#content-security-policy) |
| `… is not MapLibre GL JS as an ES module` | `loadMapLibre` needs MapLibre 6. With 5, import it and pass it as `lib` |
| `show() on a destroyed route map` | `destroy()` is final: create another one |
| `DOMParser is not defined` | `fromGpx` in Node needs a [`parser`](route-data.md#from-a-gpx-file) |

Something else? [Open an issue](https://github.com/Vondry/route-map/issues) with a small route that shows it. For a security problem see
[SECURITY.md](../SECURITY.md).
