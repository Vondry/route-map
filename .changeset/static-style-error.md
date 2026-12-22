---
'@vondry/route-map': minor
---

The static map says when its style does not load: `ready()` and `refit()` reject and the container has
`data-rm-state="error"`. It was `live` after `readyAfter`, and a blank map could be printed.
