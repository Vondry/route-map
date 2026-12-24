# Privacy, credit and CSP

## What the browser fetches

With the default style, the visitor's browser gets the style, tiles, fonts and icons from `tiles.openfreemap.org`. OpenFreeMap sees the
visitor's IP address: name it in your privacy policy. It needs no key and sets no cookies.

The library itself sends nothing anywhere. With tiles of your own (PMTiles, a tile server) as `styleUrl`, everything stays on your
origin.

## A map on request

Nothing is asked of OpenFreeMap before the map is made. To leave that to the visitor, show a picture of the route with a button, and load the map on its click:

```ts
button.addEventListener('click', () => {
  button.hidden = true;
  mountRouteMap(element, { lib: () => import('maplibre-gl'), data, placeholder });
}, { once: true });
```

The picture comes from [`routeSvg`](server-rendering.md), `lib` as a function from [A fast page](getting-started.md#a-fast-page). It is the lightest page too.

## The credit

The licences of the map's data ask for a visible credit, for the default style "OpenFreeMap © OpenMapTiles Data from OpenStreetMap",
on paper too. MapLibre takes it from the style:

- on the interactive map it is behind the ⓘ;
- on [a static map](static-map.md) it is written in the corner;
- `snapshot()` has none: put it beside the picture.

## Content-Security-Policy

A strict policy for the default style, with everything else on your origin:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';
  connect-src 'self' https://tiles.openfreemap.org; img-src 'self' data: blob: https://tiles.openfreemap.org;
  worker-src 'self' blob:
```

- The library adds no inline script, and sets styles through the CSSOM only: it needs no `'unsafe-inline'`.
- `blob:` in `worker-src` is for a MapLibre that starts its worker from a blob. A worker served as a file
  ([`loadMapLibre({ worker })`](building-blocks.md#loading-maplibre-by-url)) needs only `'self'`.
- MapLibre from another origin needs that origin in `script-src`, and its stylesheet's in `style-src`.
- With another map style put its host in place of `tiles.openfreemap.org`.

A blocked worker is the usual mistake: the map's background shows, the route does not. See
[Troubleshooting](troubleshooting.md).
