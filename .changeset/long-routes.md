---
'@vondry/route-map': patch
---

A tiny GPX file with points on opposite sides of the Earth no longer freezes the page: at most 100 km labels (the step
grows, from 1,000 km on with the default 10 km), 200 arrows and 20,000 measurements of the steepest gradient. A km label
step of 0 is the default one instead of an endless loop; a route of infinite length has no profile.
