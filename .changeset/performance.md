---
'@tomvondracek/route-map': patch
---

Faster: a stretch being dragged is measured and drawn at most once a frame, the profile's box is measured once per
visit of the pointer, heights are found by halving instead of a scan, the markers are measured once per placing (not five
times and more), places on the screen are projected once, `Intl` objects are kept, `setRouteVisible()` adds one render
listener instead of nine. The profile takes no text selection while dragged (`styles.css`), and its frame is cancelled
on `destroy()`.
