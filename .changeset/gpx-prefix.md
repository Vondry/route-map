---
'@tomvondracek/route-map': patch
---

Security: `fromGpx` took seconds on a small GPX file with a very long namespace prefix, which could block a server in Node or a page in
Safari. A file with thousands of waypoints no longer gets a pin for each: see `maxPins`.
