---
'@vondry/route-map': patch
---

`park()` drops the picked stretch from the map; `attach()` brings `--rm-route-color` and `data-rm-state` to the new
container, and a map parked before it was drawn turns live. The casing keeps its opacity for another route without the
stretch layers. `select()` works with a profile that is only an `svg`. The static map's `ready()` and `refit()` resolve
after `destroy()`.
