---
'@vondry/route-map': minor
---

`show()` rejects when the map cannot be made (no WebGL) or its style or worker does not load, instead of never settling. The new
`error` event and `data-rm-state="error"` on the container say the same; `mountRouteMap()` logs it.
