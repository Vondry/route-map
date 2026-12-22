# @tomvondracek/route-map

Headless route maps for [MapLibre GL JS](https://maplibre.org). It draws the route line, arrows of the riding direction
that never cover anything, km labels, the names of the places on the route, and an elevation profile where a stretch can
be picked by mouse, two fingers or a tap between two stops. One map is kept alive across page swaps. It was built for the
cycling race [Zlaté kolo Vysočiny](https://zlatekolovysociny.cz) and works for any route: cycling, running, hiking.

![A route map with the stretch between two refreshment stops picked: it is drawn over the faded route, with its length, climbing, longest climb and steepest gradient under the elevation profile](https://raw.githubusercontent.com/Vondry/route-map/main/docs/example.jpg)

*The picture is taken from the [`examples/`](https://github.com/Vondry/route-map/tree/main/examples) directory: the
[Tailwind example](https://github.com/Vondry/route-map/tree/main/examples/tailwind) with a stage picked on the profile.
Run it with `npm run dev`. Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap.*

- **Your MapLibre.** `maplibre-gl` 5 or 6 is a peer dependency, passed in: the library ships none of it. (Its optional
  `loadMapLibre()` loads MapLibre by URL, which needs MapLibre 6's ES module build; with 5, import MapLibre through your
  bundler and pass it as `lib`.)
- **Your CSS.** The markup is unstyled, with `data-part` / `data-state` attributes. An optional class map puts
  Tailwind, BEM or any classes on each part, and every part can be replaced. The only CSS of its own (`styles.css`)
  covers behaviour, inside `:where()`.
- **Your language.** One flat dictionary in MapLibre's own `locale` format translates MapLibre's controls and the
  library's texts together, with plurals and `Intl` numbers. Packs are included for cs, de, en, pl and sk.
- **Small.** ESM, tree-shakeable, no dependencies: about 17 kB brotli for the quick start, 2 kB for the geometry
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

**Credit.** The map data's licences ask for a visible credit (for OpenFreeMap: "OpenFreeMap © OpenMapTiles Data from
OpenStreetMap"), on paper too. MapLibre adds it from the style: folded behind an ⓘ on the interactive map, written out in the
corner of `createStaticRouteMap`. `snapshot()` is the map's canvas alone: put the credit beside the picture.

**Privacy and Content-Security-Policy.** With the default style the visitor's browser fetches the style, tiles, fonts
and sprites from `tiles.openfreemap.org`: their IP address reaches OpenFreeMap (name it in your privacy policy), and a
CSP needs `connect-src` and `img-src https://tiles.openfreemap.org`, and `worker-src` must allow MapLibre's worker
(see MapLibre's CSP notes; serving your own copy, `loadMapLibre({ worker })`, keeps it on your origin). The library adds no inline script; it sets styles only through the
CSSOM, so `style-src` needs no `'unsafe-inline'` for it. Self-hosted tiles (PMTiles, your own tile server) keep everything
on your origin.

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';
  connect-src 'self' https://tiles.openfreemap.org; img-src 'self' data: blob: https://tiles.openfreemap.org;
  worker-src 'self' blob:
```

`blob:` in `worker-src` is for a MapLibre that starts its worker from a blob; a worker served as a file from your origin
(`loadMapLibre({ worker })`) needs only `'self'`. MapLibre loaded from another origin needs that origin in `script-src`
(and its stylesheet's in `style-src`).

## Layers of the API

Start at the top and go down only as far as you need.

| Level | What | For |
|---|---|---|
| `mountRouteMap(container, { lib, data, profile })` | everything, one call | a page with a route |
| `createRouteMap(container \| map, options)` → `show(data, { profile, placeholder, back })` | one map for the whole visit: other routes (`show`), page swaps (`park` / `attach`), notes (`focusNote`), events | sites with tabs or soft navigation |
| `createStaticRouteMap(container, data, options)` → `ready()`, `refit()`, `snapshot()` | a map for paper: not interactive, print resolution, its picture | print sheets, images |
| `routeSvg(data)`, `profileSvg(data)` | the route and its profile as SVG markup, without a DOM | servers, mails, lists of routes |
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
placeholder with CSS on that attribute. When the map cannot be shown (no WebGL, its style does not load, or MapLibre's worker is
blocked, say by `worker-src`), or the route has no line, it is `error`: `show()` rejects (it never throws) and the `error` event says why. MapLibre 5 does not report a
blocked worker: the route map gives it 15 s after the style has loaded. If it was only slow, `live` still follows.
`createStaticRouteMap` sets the same attribute: when its style does not load, `ready()` and `refit()` reject, so no blank map is printed.

### Server rendering

The package imports and runs in Node without a DOM, and `RouteData` is plain JSON. What works where today:

| On the server | In the browser only |
|---|---|
| `routeSvg`, `profileSvg`: the route and its profile as SVG markup | `mountRouteMap`, `createRouteMap`, `createStaticRouteMap`: MapLibre needs WebGL |
| `fromCoordinates`, `fromGeoJSON`; `fromGpx` with a `parser` | `createElevationProfile`, `loadMapLibre` |
| the geometry, `createTranslator` | |

So a server sends the picture, seen at once and without JavaScript, and the map takes its place:

```js
// the server
import { profileSvg, routeSvg } from '@tomvondracek/route-map';
const html = `
  <div id="map"><div id="placeholder">${routeSvg(data, { label: 'The route on a map' })}</div></div>
  <div id="profile">${profileSvg(data)}</div>
  <script type="application/json" id="data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
```

```css
#map { position: relative; height: 420px }
#placeholder { position: absolute; inset: 0; z-index: 1; box-sizing: border-box; padding: 40px; background: #eef0ea; transition: opacity .3s, visibility .3s }
#map[data-rm-state="live"] #placeholder { opacity: 0; visibility: hidden }
```

```js
// the browser
mountRouteMap(document.getElementById('map'), {
  lib: maplibregl,
  data: JSON.parse(document.getElementById('data').textContent),
  profile: document.getElementById('profile'),
  placeholder: document.getElementById('placeholder'),
});
```

With the map's `look.padding` (40 px) as the placeholder's padding the picture lies exactly where the map draws the line; give
`routeSvg` the same `look` as the map. The pictures have the line and the heights alone, no pins, arrows or labels. Values
from the route's data are escaped in them, and they need nothing of a Content-Security-Policy.

There is no component for React or another framework yet. In one of your own make the map once the component is in the page
(React's `useEffect`) and call `destroy()` when it leaves; pass `language`, which a server cannot read from the page.

## Data

```ts
interface RouteData {
  line: [lng, lat, ele | null, km][];  // km from the start; across the 180° meridian lng goes on: 179.9, 180.1
  profile: [km, ele][];
  length: number;                      // km
  bbox: [west, south, east, north];
  ascent?: number;                     // m, published: a stretch's climbing is scaled to add up to it
  climbHysteresis?: number;            // m (default 2)
  notes: { type, km?, kmTo?, lat?, lng?, segment?, title?, place?, text? }[];
  places?: { name, lat, lng, class: 'town' | 'village', rank? }[];
  color: string;                       // any CSS colour or var(--…); what is none gives the default
}
```

`fromGpx` / `fromGeoJSON` compute this in the browser. Points and waypoints without a valid position are left out;
a track of several segments is ridden in order (`segments: 'join'`, the jump between two segments counted as a straight
line) or reduced to its longest segment (`segments: 'longest'`). A server can send it as JSON instead, as the race's site does.
In Node, `fromGpx` takes a `parser` (linkedom, @xmldom/xmldom): for GPX files from visitors use one that does not
resolve external entities, as those two and every browser do not.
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

// 3. your own markup for a part: an element (safe with any data) …
createRouteMap(el, {
  lib,
  render: {
    pin: (note) => {
      const pin = document.createElement('button');
      pin.className = 'pin';
      pin.dataset.type = note.type;           // data from a GPX file is text, never markup
      pin.append(icons[note.type] ?? '•');    // your own icon: a string or an element
      return pin;
    },
  },
});
// … or a string of markup, parsed as HTML: put only your own markup in it, never the route's data unescaped
```

A `render` hook that returns a string has it parsed as HTML (its first element is used). Note titles, places and
types come from the route's data: a GPX file from a visitor can carry markup in them. Build the part as an element,
as above, or escape every value you put into the string.

The SVG colours and the arrows can be themed with custom properties (on the map's or the profile's container, or
`:root`): `--rm-route-color` (set by the library to the route's colour), `--rm-surface`, `--rm-ink`, `--rm-ink-2`,
`--rm-stroke`, `--rm-caution`, `--rm-climb`, `--rm-dot`, `--rm-arrow-fill`, `--rm-arrow-stroke`; `--rm-arrow-delay`
staggers the arrows' appearing.

The profile is a slider for the keyboard: Tab to it, the arrow keys (Page Up / Down, Home, End) move along the route, with
Shift they pick a stretch, Enter picks the one between two stops, Esc drops it. A `role` or `tabindex` of your own stays.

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
- `kmLabels: { step: 5 }` puts a km label every 5 km (the step grows on a route that would have over 100 of them); `look.arrows: { spacing: 250, min: 4 }` sets how many arrows.
- `climb: { minGrade, maxDrop, minGain }` decides what counts as a climb. The default 3.5 % was chosen by a sweep
  over 52 real stretches.
- `ids: layerIds('ride-')` prefixes the layer ids; `on('map')` lets you add your layers before the route.
- `mapOptions` is passed to `new Map()`; `lazy: true` creates the map only near the viewport.
- An existing map: `createRouteMap(myMap, { lib })` draws on it, with no second map.
- A note with a position is a pin, an HTML element that moves with the map: fine for some hundreds. Thousands (a GPX file's
  waypoints) make the map slow to drag: take them out of `data.notes` and draw them as a layer of your own (`on('map')`).

The `examples/` folder has each of these as a page (`npm run dev`).

## Development

The package runs on Node 20 and later (its geometry, texts and input outside a browser; CI installs the packed package
into a project on Node 20); developing it needs Node 22.12 or later (Vitest, tsdown, size-limit).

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

Releases, as on Packagist, by a tag:

```sh
npx changeset                   # with each change: what it is (patch / minor / major) and a line for the changelog
npx changeset version           # at a release: the version in package.json and CHANGELOG.md
git commit -am "chore: release 0.2.0" && git tag v0.2.0 && git push origin main v0.2.0
```

The tag starts the Release workflow: the checks and the Chromium e2e tests, `npm publish` with provenance (npm trusted
publishing, from the GitHub environment `npm`), and a GitHub release with the changelog's notes.

A security problem: please report it privately, see [SECURITY.md](https://github.com/Vondry/route-map/blob/main/SECURITY.md).

## License

MIT © Tomas Vondracek. The fixture glyphs are Noto Sans (SIL OFL 1.1); the fixture place names are
© OpenStreetMap contributors (ODbL).
