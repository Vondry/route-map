---
'@tomvondracek/route-map': patch
---

Fixed:

- the direction arrows follow the road on a map the visitor has turned;
- a listener that throws no longer leaves `show()` waiting, nor refuses the route: its error is reported as the browser reports others;
- `show()` while another style loads (`setStyle(url, { diff: false })`) waits for it;
- a route without heights no longer leaves the last route's profile on the page;
- `attributionControl: { compact: false }` is no longer folded on narrow maps;
- `createStaticRouteMap` that throws leaves no map behind;
- a parked map keeps its picture when the page's `<body>` is replaced (Turbo Drive);
- `park()` and `attach()` on a map of your own no longer leave it without the picked stretch;
- a caution at one place is named under the pointer; Esc that has closed a dialog leaves the stretch; `destroy()` takes `data-rm-state` off;
- `select()` from code puts the ends in order and on the route; broken GPX and GeoJSON files give clear errors; `fromGpx` reads with @xmldom/xmldom 0.8;
- the package's types no longer need those of `geojson`.

Faster: a dragged stretch on long recordings, whose figures follow a few times a second where the device is slow.
