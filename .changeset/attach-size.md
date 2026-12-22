---
'@vondry/route-map': patch
---

`attach()` without `park()` before it, or after a `park()` while the map was hidden, keeps the map's size (it fell to a
height of 0). `restoreElement()` leaves the size of an element it did not change.
