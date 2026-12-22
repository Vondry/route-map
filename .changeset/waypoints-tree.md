---
'@vondry/route-map': patch
---

Faster: waypoints without a km are placed by a search tree. 20,000 of them on a recording of 50,000 points took over a
second, now a fraction of it.
