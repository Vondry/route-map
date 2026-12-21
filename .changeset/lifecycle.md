---
'@tomvondracek/route-map': patch
---

Lifecycle fixes: `destroy()` on a map the host made takes the route's layers, sources, obstacle images and listeners off
it (new `removeRouteLayers()`); `destroy()` resolves any `show()` still waiting; a map parked while it loads is not marked
live; the static map's `destroy()` no longer marks its container live; `remove()` of the track markers brings back the
markers that gave way to arrows; `obstacles()` refuses an edge of 0 px and caps a marker's squares at 32.
