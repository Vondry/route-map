---
'@vondry/route-map': patch
---

The profile of a long GPX file keeps the highest and lowest points (a summit could be cut by metres); thousands of
waypoints are placed many times faster; GeoJSON features without a geometry are skipped, other geometries named in the
error. The profile's km labels suit short and very long routes, and a route without a length has no profile.
