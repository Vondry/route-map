---
'@tomvondracek/route-map': minor
---

`lib` can be a function that loads MapLibre, `() => import('maplibre-gl')`: it is called when the map is needed. With `lazy` that is once the
container comes near the viewport and the page itself has loaded, so a page with a map loads as fast as one without. The elevation profile
works before MapLibre is there. MapLibre given as before works as before.
