# @tomvondracek/route-map

Headless route maps for [MapLibre GL JS](https://maplibre.org). It draws the route line, arrows of the riding direction
that never cover anything, km labels, the names of the places on the route, and an elevation profile where a stretch can
be picked by mouse, two fingers or a tap between two stops. One map is kept alive across page swaps. It was built for the
cycling race [Zlaté kolo Vysočiny](https://zlatekolovysociny.cz) and works for any route: cycling, running, hiking.

- **Your MapLibre.** `maplibre-gl` 5 or 6 is a peer dependency, passed in: the library ships none of it.
- **Your CSS.** The markup is unstyled, with `data-part` / `data-state` attributes. An optional class map puts
  Tailwind, BEM or any classes on each part, and every part can be replaced. The only CSS of its own (`styles.css`)
  covers behaviour, inside `:where()`.
- **Your language.** One flat dictionary in MapLibre's own `locale` format translates MapLibre's controls and the
  library's texts together, with plurals and `Intl` numbers. Packs are included for cs, de, en, pl and sk.
- **Small.** ESM, tree-shakeable, no dependencies: about 13.5 kB brotli for the quick start, 2 kB for the geometry
  alone.

## Install

```sh
npm install @tomvondracek/route-map maplibre-gl
```

## Quick start

```html
<div id="map" style="height: 420px"></div>
<div id="profile"></div>
```

```js
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@tomvondracek/route-map/styles.css';
import { fromGpx, mountRouteMap } from '@tomvondracek/route-map';

const data = fromGpx(await (await fetch('/my-route.gpx')).text(), { color: '#007942' });
mountRouteMap(document.getElementById('map'), { lib: maplibregl, data, profile: document.getElementById('profile') });
```

The map uses OpenFreeMap's Liberty style by default (no key, no cookies); `styleUrl` takes any other.

## Layers of the API

Start at the top and go down only as far as you need.

| Level | What | For |
|---|---|---|
| `mountRouteMap(container, { lib, data, profile })` | everything, one call | a page with a route |
| `createRouteMap(container \| map, options)` → `show(data, { profile, placeholder, back })` | one map for the whole visit: other routes (`show`), page swaps (`park` / `attach`), notes (`focusNote`), events | sites with tabs or soft navigation |
| `createStaticRouteMap(container, data, options)` → `ready()`, `refit()`, `snapshot()` | a map for paper: not interactive, print resolution, its picture | print sheets, images |
| `createElevationProfile(svg, data, options)` | the profile alone, with `hover` / `select` events | a profile beside a map of your own |
| `addRouteLayers`, `addTrackMarkers`, `addPlaces`, `obstacles`, `paintSelection`, `setRouteVisible`, `setRouteData` | the building blocks, on any MapLibre map | your own composition |
| `@tomvondracek/route-map/geometry` | `pointAt`, `stretchMeter`, `longestClimb`, `arrowPlaces`, `arrowCount`, `fitFrame`, `simplify` | servers, tests, other renderers |
| `@tomvondracek/route-map/input` | `fromGpx`, `fromGeoJSON`, `fromCoordinates` | turning what you have into `RouteData` |

### One map for the whole visit

```js
const rm = createRouteMap(document.getElementById('map'), { lib: maplibregl, lazy: true, locale: cs, language: 'cs' });
rm.on('map', ({ map }) => { /* your own layers, before the route is added */ });
rm.on('live', () => { /* the route is drawn */ });

await rm.show(route50, { placeholder, back, profile: { svg, hover, status, clearButton } });
await rm.show(route100);    // a distance tab: the same map, no camera flight, the old line never shows
rm.park();                  // a soft navigation takes the page away: the map waits off-screen, alive
rm.attach(newContainer);    // …and comes back instantly
```

While a route is being drawn the container has `data-rm-state="loading"`, and `live` once it is drawn. Fade your
placeholder with CSS on that attribute.

## Data

```ts
interface RouteData {
  line: [lng, lat, ele | null, km][];  // km from the start
  profile: [km, ele][];
  length: number;                      // km
  bbox: [west, south, east, north];
  ascent?: number;                     // m, published: a stretch's climbing is scaled to add up to it
  climbHysteresis?: number;            // m (default 2)
  notes: { type, km?, kmTo?, lat?, lng?, segment?, title?, place?, text? }[];
  places?: { name, lat, lng, class: 'town' | 'village', rank? }[];
  color: string;
}
```

`fromGpx` / `fromGeoJSON` compute this in the browser. Points and waypoints without a valid position are left out;
a track of several segments is ridden in order (`segments: 'join'`, the jump between two segments counted as a straight
line) or reduced to its longest segment (`segments: 'longest'`). A server can send it as JSON instead, as the race's site does.
The map's look is `look` (a deep-partial override of `DEFAULT_ROUTE_LOOK`): casing, line width, arrows
(`spacing` px per arrow, `min`), caution stripes, the stretch's look, the place labels' fonts and colours, padding.

## Styling

Every element the library makes has `data-rm` and `data-part`:

| Part | Element |
|---|---|
| `pin` (+ `data-type`) | a note's marker (a button) |
| `arrow`, `arrow-icon` | a direction arrow; the icon is turned along the road |
| `km-label` | a km label |
| `dot` | the map's dot under the profile's pointer |
| `popup` | a note's popup content |
| `profile`, `profile-area`, `profile-line`, `profile-caution`, `profile-stop`, `profile-axis`, `profile-cursor`, `profile-point`, `profile-selection`, `profile-shade`, `profile-edge`, `profile-mark`, `profile-mark-line` | the profile's SVG |
| `stretch`, `stretch-title`, `stretch-names`, `stretch-range`, `stretch-length`, `stretch-length-label`, `stretch-length-value` | the stretch's heading |
| `figures`, `figure`, `figure-value`, `figure-label`, `climb-button` (`aria-pressed`), `climb-value`, `climb-inline-label`, `separator`, `sr-only` | its figures |
| `profile-hover`, `profile-status` (`data-state="empty"` / `"selected"`), `profile-clear`, `profile-footer` | what `mountRouteMap` makes for the profile |

The three ways to style them can be combined:

```js
// 1. CSS on the parts
[data-part="pin"][data-type="food"] { background: #b51108 }

// 2. classes per part: Tailwind, BEM, anything
createRouteMap(el, { lib, classes: { pin: 'size-6 rounded-full bg-slate-900', 'km-label': 'ride-map__km' } });

// 3. your own markup for a part
createRouteMap(el, { lib, render: { pin: (note, title) => `<button class="pin ${note.type}">${icons[note.type]}</button>` } });
```

The SVG colours come from custom properties with fallbacks: `--rm-route-color`, `--rm-surface`, `--rm-ink`,
`--rm-ink-2`, `--rm-stroke`, `--rm-caution`, `--rm-climb`, `--rm-dot`, `--rm-arrow-fill`, `--rm-arrow-stroke`.
Explanations use `title` by default; `attrs.tooltip(text, extra)` gives your tooltip's attributes instead.

With your own profile elements: give the stretch line (`status`) `aria-live="polite"`, but not the hover line, which
changes with every move of the pointer. A clear button with only an icon (`<span aria-hidden="true">✕</span>`) is named
by the library (`ElevationProfile.Clear`).

## Languages

```js
import cs from '@tomvondracek/route-map/locales/cs';
createRouteMap(el, { lib, locale: cs, language: 'cs' });
```

`locale` is passed to MapLibre's own `locale` option as well, so its zoom buttons and gesture hints change with the
same object. Keys:

- MapLibre's: `NavigationControl.ZoomIn`, `CooperativeGesturesHandler.MacHelpText`, …
- the library's: `RouteMap.*`, `RouteMarkers.Km`, `ElevationProfile.*` (see `ROUTE_MAP_EN`)

A missing key falls back to English. Texts are templates: `'{km} km'`, and
`'{count, plural, one {# map} few {# maps} other {# maps}}'` picks the form by `Intl.PluralRules`. Numbers follow
`language` (`12,5 km` in cs). To use i18next, FormatJS or a server's translations, pass
`format: (key, params) => string | undefined`.

## Customising

- `features: { arrows, kmLabels, places, obstacles, selection, dot, popups, controls }` switches each part on or off.
- `noteTypes: { stops: ['hut'], cautions: [], start: 'trailhead' }` sets which of your note types are stops (dotted
  lines; a tap between two picks the stage), cautions (bands) and the start.
- `kmLabels: { step: 5 }` puts a km label every 5 km; `look.arrows: { spacing: 250, min: 4 }` sets how many arrows.
- `climb: { minGrade, maxDrop, minGain }` decides what counts as a climb. The default 3.5 % was chosen by a sweep
  over 52 real stretches.
- `ids: layerIds('ride-')` prefixes the layer ids; `on('map')` lets you add your layers before the route.
- `mapOptions` is passed to `new Map()`; `lazy: true` creates the map only near the viewport.
- An existing map: `createRouteMap(myMap, { lib })` draws on it, with no second map.

The `examples/` folder has each of these as a page (`npm run dev`).

## Development

```sh
npm run dev      # the examples (OpenFreeMap tiles)
npm run check    # lint, types, unit tests (coverage ≥ 95 % lines), build, package shape, size budgets
npm run e2e      # Playwright, headless: Chromium, WebKit, Firefox, desktop and touch, offline fixtures
```

The e2e tests run the examples in real browsers without network (fixture style, glyphs and routes in `test/fixtures`):

- mouse drags, two-finger picks (real CDP touches in Chromium);
- the touch direction lock;
- arrows that cover no pin, label or arrow, on pocket, phone and desktop maps;
- tab switches without a camera flight;
- park / attach keeping one WebGL context;
- the print map's resolution and picture;
- languages and accessibility (axe).

The geometry is checked against the outputs of the code it was extracted from, for four real routes.

Releases: `npx changeset`, then merge the version PR (npm trusted publishing with provenance).

## License

MIT © Tomas Vondracek. The fixture glyphs are Noto Sans (SIL OFL 1.1); the fixture place names are
© OpenStreetMap contributors (ODbL).
