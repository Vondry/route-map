---
'@vondry/route-map': patch
---

`loadMapLibre()` called again for a MapLibre that is there already brings its own `css` and `worker`; they were ignored.
Calls at the same time wait for one stylesheet.
