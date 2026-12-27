---
'@tomvondracek/route-map': patch
---

Faster: the elevation profile draws one of the stops and cautions that lie at the same pixel, so a file with thousands of them no longer stops a browser
without a graphics card. A route of hundreds of laps in one place no longer holds the map up when it is zoomed in. The profile is drawn
once when it is made, not twice.
