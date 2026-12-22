---
'@vondry/route-map': patch
---

`createStaticRouteMap` throws for a route without at least two points, as `show()` rejects, before it makes a map.
