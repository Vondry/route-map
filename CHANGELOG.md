# @tomvondracek/route-map

## 0.1.0

### Minor Changes

- e3ea168: First release: route maps for MapLibre GL JS — the route line, direction arrows, km labels, place names, label
  obstacles, an elevation profile with stretch picking (mouse, two fingers, a tap between stops), one map kept for a whole
  visit, a static map for paper, GPX / GeoJSON input, headless parts and MapLibre-compatible localisation (cs, de, en,
  pl, sk).
- 3228e5a: The profile shows a stretch's figures also for a route without a stored `ascent` (counted from its heights, unscaled).
  New option `steepWindow` (km, default 0.2) for the steepest gradient, named in `ElevationProfile.TipGrade` as
  `{window}` in every locale pack. The profile's point is ringed in `--rm-surface` instead of a fixed white.

### Patch Changes

- d316e91: Accessibility: the clear button `profileIn()` makes reads "Show the whole route" (its ✕ is hidden from screen readers),
  and any clear button without a name of its own text is named; the hover line no longer has `aria-live`.
- 58cd379: Docs: `render` hooks build parts as elements (a string is parsed as HTML: never put the route's data into it unescaped);
  a privacy and Content-Security-Policy note for the default OpenFreeMap style; `styles.css` lists the `--rm-*` custom
  properties.
- 953fc3d: `fromGpx()` leaves out points and waypoints without a valid position (they were put at 0° 0°); `fromGpx()` and
  `fromGeoJSON()` take `segments: 'join' | 'longest'`. `formatMessage()` fills in only the given parameters (not
  `Object.prototype`'s) and a nested plural's `#` is its own number. `routeLook()` ignores `__proto__`, `constructor` and
  `prototype`. `loadMapLibre()` takes a stylesheet that failed out of `<head>` (a later try loads it again), compares a
  stylesheet's origin as well as its path, and refuses a module that is not MapLibre.
- 3a287c4: Lifecycle fixes: `destroy()` on a map the host made takes the route's layers, sources, obstacle images and listeners off
  it (new `removeRouteLayers()`); `destroy()` resolves any `show()` still waiting; a map parked while it loads is not marked
  live; the static map's `destroy()` no longer marks its container live; `remove()` of the track markers brings back the
  markers that gave way to arrows; `obstacles()` refuses an edge of 0 px and caps a marker's squares at 32.
- 3cf6719: `restoreElement()` gives a parked map back its own inline size (`width: 100%; height: 100%`): after `park()` and
  `attach()` the map follows its container's size again instead of keeping MapLibre's 300 px fallback.
- ace6c36: Faster: a stretch being dragged is measured and drawn at most once a frame, the profile's box is measured once per
  visit of the pointer, heights are found by halving instead of a scan, the markers are measured once per placing (not five
  times and more), places on the screen are projected once, `Intl` objects are kept, `setRouteVisible()` adds one render
  listener instead of nine. The profile takes no text selection while dragged (`styles.css`), and its frame is cancelled
  on `destroy()`.
