---
'@vondry/route-map': patch
---

A route across the 180° meridian is framed as it is, not as a line around the whole world: `fromGpx`, `fromGeoJSON` and
`fromCoordinates` let its longitudes go on past 180 (179.9, 180.1), and its arrows stand on both sides.
