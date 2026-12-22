---
'@vondry/route-map': patch
---

The static map's `refit()` waits for the new marks when the km label step changes; `snapshot()` right after it could miss
the labels' last places.
