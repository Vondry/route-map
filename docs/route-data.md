# Route data

Every function takes the same plain object, `RouteData`. Make it from a GPX file, from GeoJSON or from coordinates, in the
browser or on a server, or write it yourself: it is JSON.

## From a GPX file

```ts
import { fromGpx } from '@tomvondracek/route-map/input';

const data = fromGpx(gpx, {
  color: '#007942',
  waypointType: (waypoint) => (waypoint.sym === 'Restaurant' ? 'food' : 'info'),
});
```

The track's points are read, or the route's (`<rtept>`) when the file has no track. Waypoints become [notes](#notes),
placed at the km of the nearest point of the line. Points and waypoints without a valid position are left out. A file that
is not XML, or has fewer than two points, throws.

`fromGpx` needs a `DOMParser`. Node has none, so give it one:

```ts
import { DOMParser } from '@xmldom/xmldom'; // from 0.8.15 or 0.9.12 on, or from linkedom

const data = fromGpx(gpx, { parser: new DOMParser() as unknown as globalThis.DOMParser });
```

For files from visitors use a parser that does not resolve external entities. Browsers, linkedom and @xmldom/xmldom do not.
Keep it up to date: a crafted file slows earlier versions of @xmldom/xmldom down. A file that declares entities of its own is refused.

## From GeoJSON or coordinates

```ts
import { fromCoordinates, fromGeoJSON } from '@tomvondracek/route-map/input';

fromGeoJSON(geojson, { color: 'teal' });
fromCoordinates([[16.12, 49.32, 540], [16.13, 49.33, 552]]); // [lng, lat, height in metres]
```

`fromGeoJSON` takes a LineString, a MultiLineString, a Feature of one, or a FeatureCollection, from which it takes the first line.

## Options

`fromGpx`, `fromGeoJSON` and `fromCoordinates` share these:

| Option | Default | |
|---|---|---|
| `color` | `#1f5fa8` | the route's colour |
| `notes` | none | [notes](#notes) of your own; with GPX they are added to the waypoints |
| `places` | none | [places](#places) labelled on the map |
| `segments` | `'join'` | a track of several segments: `'join'` rides them in order and counts the gap as a straight line (right for a lost GPS signal), `'longest'` keeps the longest alone |
| `climbHysteresis` | `2` | metres a rise must exceed to count: smooths the noise of measured heights |
| `profilePoints` | `400` | points of the elevation profile at most; the highest and lowest are always kept |

`fromGpx` also has `parser` and `waypointType`, shown above.

## The object

```ts
interface RouteData {
  line: [lng: number, lat: number, ele: number | null, km: number][];
  profile: [km: number, ele: number][];
  length: number;                                   // km
  bbox: [west: number, south: number, east: number, north: number];
  ascent?: number;                                  // metres
  climbHysteresis?: number;                         // metres
  notes: RouteNote[];
  places?: RoutePlace[];
  color: string;
}
```

- **`line`**: at least two points, `km` counted from the start. Across the 180° meridian the longitudes go on (179.9, 180.1).
- **`profile`**: empty when the heights are not known; there is then no elevation profile.
- **`ascent`**: the total you publish; the `from…` functions give 0 when the heights are not known. The climbing of a picked stretch is scaled, so that all stretches add up to it.
- **`color`**: any CSS colour, or a variable of the page (`var(--brand)`). What is no colour gives the default.

## Notes

A note is something on the route: the start, a stop, a dangerous stretch.

| Field | |
|---|---|
| `type` | `start`, `food`, `drink`, `caution`, `info`, or a type of your own |
| `lat`, `lng` | where its pin stands; without them the note has no pin |
| `km` | where it is on the route. The `from…` functions work it out from the position |
| `kmTo` | the end of a stretch (a caution) |
| `segment` | the stretch's own line, `[lng, lat][]`, drawn as stripes over the route |
| `title`, `place` | shown in the pin's popup; without a title the type's name is used |
| `text` | yours to use, in a [popup of your own](styling.md#your-own-markup) |

The type decides what the elevation profile does with it. Say which of your types are which:

```ts
mountRouteMap(element, {
  lib: maplibregl,
  data,
  noteTypes: { stops: ['hut'], cautions: ['road-crossing'], start: 'trailhead' },
  locale: { 'RouteMap.Note.hut': 'Mountain hut' }, // the type's name
});
```

By default `food` and `drink` are stops, `caution` is a caution and `start` the start. Stops are dotted lines on the profile,
and a click between two picks the stretch. Cautions are bands.

A pin is an HTML element the browser moves with the map: about 100 stay smooth on a weak phone, some hundreds on a computer. Over
[`maxPins`](route-map.md#options) (1000) the start, the stops and the cautions keep their pins, and the other notes are points drawn by the map, with the same
popups.

## Places

Towns and villages the route passes through, labelled beside their points; MapLibre keeps the labels that fit.

```ts
data.places = [
  { name: 'Žďár nad Sázavou', lat: 49.563, lng: 15.939, class: 'town' },
  { name: 'Pyšel', lat: 49.265, lng: 16.093, class: 'village', rank: 3 },
];
```

Towns go first, then the lower `rank`.

## Sending it to the browser

`compactRoute(data)` rounds positions to 0.1 m, heights to 0.1 m and km to 1 m: about half the JSON. `cssColor(color)` gives a colour safe to put into
your own CSS: what is no colour becomes the default.

## Files from visitors

Treat a visitor's file as untrusted, and the library does too: its texts are put into the page as text, never as markup, and its
colour is checked. The one exception is a `render` hook of yours that returns a string: see
[your own markup](styling.md#your-own-markup). The promises are in [SECURITY.md](../SECURITY.md).
