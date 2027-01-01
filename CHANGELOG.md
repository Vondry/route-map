# @tomvondracek/route-map

## 1.1.2

### Patch Changes

- Development dependencies updated (`typescript-eslint` 8.79.0) and a 3-day release age cooldown added in `.npmrc` (`min-release-age=3`). The library code and its published API are unchanged from 1.1.1.

## 1.1.1

### Patch Changes

- e4cc188: Security: `cssColor()` let markup and CSS through inside a colour function (`rgb(…)`) where no canvas checks the colour, as in Node. A server that puts
  a visitor's colour into its page with it, in a `<style>` or an attribute, should update. `routeSvg()` and `profileSvg()` escape it and were not affected.
- 936f795: Security: two kinds of small GPX files made for it took `fromGpx` seconds to minutes: thousands of waypoints in the middle of a circular course, and
  points in a certain order. A file that declares XML entities is refused: Safari wrote out as much text as it asked for.
- 8a1a25d: Faster: the elevation profile draws one of the stops and cautions that lie at the same pixel, so a file with thousands of them no longer stops a browser
  without a graphics card. A route of hundreds of laps in one place no longer holds the map up when it is zoomed in. The profile is drawn
  once when it is made, not twice.
- 80f2dc8: Security: the package asks for MapLibre 5.24.1 or 6.4.1 at least. In earlier versions the credit of a map's data
  [can run a script](https://github.com/advisories/GHSA-jrc7-96c5-q579).

## 1.1.0

### Minor Changes

- 14bec3b: `lib` can be a function that loads MapLibre, `() => import('maplibre-gl')`: it is called when the map is needed. With `lazy` that is once the
  container comes near the viewport and the page itself has loaded, so a page with a map loads as fast as one without. The elevation profile
  works before MapLibre is there. MapLibre given as before works as before.
- 9baf02e: New: `maxPins` (1000), above which notes other than the start, the stops and the cautions are points drawn by the map, with the same popups;
  `compactRoute(data)`, the route in half the JSON; `prefetchMapLibre()`, MapLibre downloaded in the background; `cssColor()`, a colour safe to use.

### Patch Changes

- b2fe2bf: Fixed:
  
  - the direction arrows follow the road on a map the visitor has turned;
  - a listener that throws no longer leaves `show()` waiting, nor refuses the route: its error is reported as the browser reports others;
  - `show()` while another style loads (`setStyle(url, { diff: false })`) waits for it;
  - a route without heights no longer leaves the last route's profile on the page;
  - `attributionControl: { compact: false }` is no longer folded on narrow maps;
  - `createStaticRouteMap` that throws leaves no map behind;
  - a parked map keeps its picture when the page's `<body>` is replaced (Turbo Drive);
  - `park()` and `attach()` on a map of your own no longer leave it without the picked stretch;
  - a caution at one place is named under the pointer; Esc that has closed a dialog leaves the stretch; `destroy()` takes `data-rm-state` off;
  - `select()` from code puts the ends in order and on the route; broken GPX and GeoJSON files give clear errors; `fromGpx` reads with `@xmldom/xmldom` 0.8;
  - the package's types no longer need those of `geojson`.
  
  Faster: a dragged stretch on long recordings, whose figures follow a few times a second where the device is slow.
- 9180395: Security: `fromGpx` took seconds on a small GPX file with a very long namespace prefix, which could block a server in Node or a page in
  Safari. A file with thousands of waypoints no longer gets a pin for each: see `maxPins`.

## 1.0.1

### Patch Changes

- f320ea2: Another route is shown some 600 ms sooner: `show()` waited for the map's labels to fade out and in under the placeholder. They
  do not fade while a route waits to be shown. A route is `live` once the labels have made room for its arrows: before, they moved
  after the placeholder had gone.

## 1.0.0

### Major Changes

- 0105bff: The first stable version. Nothing changes since 0.2.1 but the type `RouteStyle`, which nothing used and is gone. From here on the
  package follows semantic versioning, and
  [Versions and stability](https://github.com/Vondry/route-map/blob/main/docs/stability.md) says what that covers. New
  [documentation](https://github.com/Vondry/route-map/blob/main/docs/README.md): guides for each part, every option with its default,
  a starter stylesheet, troubleshooting.

## 0.2.1

### Patch Changes

- cc84e3a: The package is called `@tomvondracek/route-map`. 0.2.0 was published as `@vondry/route-map`: change the name in your
  `package.json`, in the imports and in the path of `styles.css`. Nothing else changed.

## 0.2.0

### Minor Changes

- e7e1085: `createStaticRouteMap()` writes the map data's credit out in its corner, as the data's licences ask for; it had none.
  `mapOptions: { attributionControl: false }` leaves it out, for a page that puts the credit beside the map.
- 67158c3: The profile works by keyboard: a slider in the Tab order, the arrow keys move along the route, with Shift they pick a
  stretch, Enter picks the one between two stops, Esc drops it. New text `ElevationProfile.Keyboard` in every locale pack.
- 121fb27: New `routeSvg(data)` and `profileSvg(data)`: the route and its elevation profile as SVG markup, made without a DOM. A server
  can put them into the page, where the map and the live profile take their place (README, "Server rendering").
- 4d81af8: `show()` rejects when the map cannot be made (no WebGL) or its style or worker does not load, instead of never settling. The new
  `error` event and `data-rm-state="error"` on the container say the same; `mountRouteMap()` logs it.
- a883f39: The static map says when its style does not load: `ready()` and `refit()` reject and the container has
  `data-rm-state="error"`. It was `live` after `readyAfter`, and a blank map could be printed.

### Patch Changes

- b38c9fa: `attach()` without `park()` before it, or after a `park()` while the map was hidden, keeps the map's size (it fell to a
  height of 0). `restoreElement()` leaves the size of an element it did not change.
- 7d084e5: After `destroy()` a `show()` rejects saying so and leaves the page as it is (it left a second map in the container), and
  `attach()` does nothing.
- d16a9cb: Faster: the longest climb of a stretch is found in about one pass over the heights. On a long steady hill in a dense
  recording (20,000 points) dragging a stretch took over a second a frame.
- a2463a3: `fromGpx` reads files whose elements have a namespace prefix (`<gpx:trkpt>`); they were refused as having no points.
- 4d81af8: `park()` drops the picked stretch from the map; `attach()` brings `--rm-route-color` and `data-rm-state` to the new
  container, and a map parked before it was drawn turns live. The casing keeps its opacity for another route without the
  stretch layers. `select()` works with a profile that is only an `svg`. The static map's `ready()` and `refit()` resolve
  after `destroy()`.
- 0687e04: A page with `<html lang="cs_CZ">` (or `language: 'cs_CZ'`) no longer stops the map: the tag is read as `cs-CZ`, one
  `Intl` does not know as its language alone, else as English.
- 74f5283: A `lazy` map parked before it came into view appears after `attach()`; attached without `park()`, it waits for the new
  container.
- ef10d14: `loadMapLibre()` called again for a MapLibre that is there already brings its own `css` and `worker`; they were ignored.
  Calls at the same time wait for one stylesheet.
- b54544c: A tiny GPX file with points on opposite sides of the Earth no longer freezes the page: at most 100 km labels (the step
  grows, from 1,000 km on with the default 10 km), 200 arrows and 20,000 measurements of the steepest gradient. A km label
  step of 0 is the default one instead of an endless loop; a route of infinite length has no profile.
- 03d7867: `segments: 'longest'` measures each segment once: a long track followed by thousands of short segments took seconds.
- 0bed8d6: A route across the 180° meridian is framed as it is, not as a line around the whole world: `fromGpx`, `fromGeoJSON` and
  `fromCoordinates` let its longitudes go on past 180 (179.9, 180.1), and its arrows stand on both sides.
- 4d81af8: Accessibility: the static map's pins have a role for their name; the map is named "Map of the route", a back button
  without a name "Whole route"; a note of an unknown type without a title is called by its type, not by a key.
- 5a1bb55: A GPX file with track segments nested in each other no longer multiplies its points: a file of 137 kB gave 3.2 million of
  them. A segment's points and a point's height are its own children only.
- 3ada199: Faster: the longest climb of a stretch is found in n log n steps whatever the heights are. On a noisy recording of 8 hours
  (29,000 points) dragging a stretch took over 60 ms a frame, now about 6.
- b15cddc: Another route on the same `<svg>` brings its own `aria-label`: the profile kept the heights of the first one. A label of
  yours stays.
- 16e8734: The static map's `refit()` waits for the new marks when the km label step changes; `snapshot()` right after it could miss
  the labels' last places.
- ae42f87: A route's `color` MapLibre cannot read no longer leaves the line out: a variable of the page (`var(--brand)`) is looked
  up, `oklch(…)` and other colours of CSS are turned into sRGB (MapLibre 5 does not read them), and what is no colour gives
  the default, on the map as in the page.
- 0b8f7f3: The profile of a long GPX file keeps the highest and lowest points (a summit could be cut by metres); thousands of
  waypoints are placed many times faster; GeoJSON features without a geometry are skipped, other geometries named in the
  error. The profile's km labels suit short and very long routes, and a route without a length has no profile.
- 67158c3: A route's `color` that is not a colour (`url(…)`) is never put into the page's CSS; `render` hooks' markup is parsed in
  an inert template.
- 42ca175: `show()` never throws: a route without a line, or a `render` hook that throws, is a rejection and an `error` event, also
  with `lazy`, where the promise never settled.
- 7cfa903: `createStaticRouteMap` throws for a route without at least two points, as `show()` rejects, before it makes a map.
- becc9f8: A note's type without a text of its own (a GPX waypoint's `<type>`) is shown as it is, never read as a message template:
  one with thousands of nested braces froze the page.
- c27f12f: A GPX waypoint with a `<link>` keeps its own type: the link's `<type>` (`image/jpeg`, say) was taken for it.
- 5130a5f: A GPX waypoint off the globe (a latitude over 90°) is left out, as such track points are: MapLibre refused the whole
  route for it.
- a1e211e: Faster: waypoints without a km are placed by a search tree. 20,000 of them on a recording of 50,000 points took over a
  second, now a fraction of it.

## 0.1.0

### Minor Changes

- 7bb55f7: First release: route maps for MapLibre GL JS — the route line, direction arrows, km labels, place names, label
  obstacles, an elevation profile with stretch picking (mouse, two fingers, a tap between stops), one map kept for a whole
  visit, a static map for paper, GPX / GeoJSON input, headless parts and MapLibre-compatible localisation (cs, de, en,
  pl, sk).
- fd5b830: The profile shows a stretch's figures also for a route without a stored `ascent` (counted from its heights, unscaled).
  New option `steepWindow` (km, default 0.2) for the steepest gradient, named in `ElevationProfile.TipGrade` as
  `{window}` in every locale pack. The profile's point is ringed in `--rm-surface` instead of a fixed white.

### Patch Changes

- 7357193: Accessibility: the clear button `profileIn()` makes reads "Show the whole route" (its ✕ is hidden from screen readers),
  and any clear button without a name of its own text is named; the hover line no longer has `aria-live`.
- 2030080: Docs: `render` hooks build parts as elements (a string is parsed as HTML: never put the route's data into it unescaped);
  a privacy and Content-Security-Policy note for the default OpenFreeMap style; `styles.css` lists the `--rm-*` custom
  properties.
- 4817b73: `fromGpx()` leaves out points and waypoints without a valid position (they were put at 0° 0°); `fromGpx()` and
  `fromGeoJSON()` take `segments: 'join' | 'longest'`. `formatMessage()` fills in only the given parameters (not
  `Object.prototype`'s) and a nested plural's `#` is its own number. `routeLook()` ignores `__proto__`, `constructor` and
  `prototype`. `loadMapLibre()` takes a stylesheet that failed out of `<head>` (a later try loads it again), compares a
  stylesheet's origin as well as its path, and refuses a module that is not MapLibre.
- fa41e5d: Lifecycle fixes: `destroy()` on a map the host made takes the route's layers, sources, obstacle images and listeners off
  it (new `removeRouteLayers()`); `destroy()` resolves any `show()` still waiting; a map parked while it loads is not marked
  live; the static map's `destroy()` no longer marks its container live; `remove()` of the track markers brings back the
  markers that gave way to arrows; `obstacles()` refuses an edge of 0 px and caps a marker's squares at 32.
- f2988e6: `restoreElement()` gives a parked map back its own inline size (`width: 100%; height: 100%`): after `park()` and
  `attach()` the map follows its container's size again instead of keeping MapLibre's 300 px fallback.
- bba9396: Faster: a stretch being dragged is measured and drawn at most once a frame, the profile's box is measured once per
  visit of the pointer, heights are found by halving instead of a scan, the markers are measured once per placing (not five
  times and more), places on the screen are projected once, `Intl` objects are kept, `setRouteVisible()` adds one render
  listener instead of nine. The profile takes no text selection while dragged (`styles.css`), and its frame is cancelled
  on `destroy()`.
