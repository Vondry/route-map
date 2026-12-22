---
'@vondry/route-map': patch
---

`fromGpx` reads files whose elements have a namespace prefix (`<gpx:trkpt>`); they were refused as having no points.
