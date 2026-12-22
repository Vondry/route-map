---
'@vondry/route-map': patch
---

A GPX file with track segments nested in each other no longer multiplies its points: a file of 137 kB gave 3.2 million of
them. A segment's points and a point's height are its own children only.
