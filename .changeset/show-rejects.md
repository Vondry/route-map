---
'@vondry/route-map': patch
---

`show()` never throws: a route without a line, or a `render` hook that throws, is a rejection and an `error` event, also
with `lazy`, where the promise never settled.
