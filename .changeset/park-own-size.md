---
'@tomvondracek/route-map': patch
---

`restoreElement()` gives a parked map back its own inline size (`width: 100%; height: 100%`): after `park()` and
`attach()` the map follows its container's size again instead of keeping MapLibre's 300 px fallback.
