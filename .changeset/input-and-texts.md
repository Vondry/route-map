---
'@tomvondracek/route-map': patch
---

`fromGpx()` leaves out points and waypoints without a valid position (they were put at 0° 0°); `fromGpx()` and
`fromGeoJSON()` take `segments: 'join' | 'longest'`. `formatMessage()` fills in only the given parameters (not
`Object.prototype`'s) and a nested plural's `#` is its own number. `routeLook()` ignores `__proto__`, `constructor` and
`prototype`. `loadMapLibre()` takes a stylesheet that failed out of `<head>` (a later try loads it again), compares a
stylesheet's origin as well as its path, and refuses a module that is not MapLibre.
