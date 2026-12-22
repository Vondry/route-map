---
'@vondry/route-map': patch
---

A route's `color` MapLibre cannot read no longer leaves the line out: a variable of the page (`var(--brand)`) is looked
up, `oklch(…)` and other colours of CSS are turned into sRGB (MapLibre 5 does not read them), and what is no colour gives
the default, on the map as in the page.
