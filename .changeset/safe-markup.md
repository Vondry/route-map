---
'@vondry/route-map': patch
---

A route's `color` that is not a colour (`url(…)`) is never put into the page's CSS; `render` hooks' markup is parsed in
an inert template.
