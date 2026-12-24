# Print and pictures

`createStaticRouteMap` draws a map for paper: not interactive, at print resolution, with its pins, arrows and labels in place.

```ts
import { createStaticRouteMap } from '@tomvondracek/route-map';

const sheet = createStaticRouteMap(element, data, { lib: maplibregl });
await sheet.ready();
window.print();
```

The element needs its printed size, in CSS too: the map does not follow it by itself. After a change call `refit()`.

| Method | |
|---|---|
| `ready()` | resolves when the map and its marks are drawn; rejects when the style does not load |
| `refit({ kmLabelRoom }?)` | frames the route again after a change of size; resolves and rejects as `ready()` does |
| `snapshot()` | the map's canvas as a PNG `Blob`: without pins, arrows, km labels and credit, which are HTML |
| `destroy()` | takes the map down |

`map` is MapLibre's map.

## Options

`lib`, `styleUrl`, `language`, `locale`, `format`, `translator`, `labels`, `look`, `classes`, `render` (`pin`, `arrow`,
`kmLabel`), `ids` and `mapOptions` are as on [the route map](route-map.md#options) (but `lib` is MapLibre itself, not a function), and

| Option | Default | |
|---|---|---|
| `pixelRatio` | `2` | device pixels per CSS pixel, at least. `2` prints at about 192 dpi, `3` at 288 |
| `kmLabelRoom` | `50` | px between two km labels; with less room every other one is left out |
| `readyAfter` | `8000` | ms after which the map counts as ready though some tiles are missing. Without a style by then it is an error |

## When it fails

`createStaticRouteMap` throws for a route with fewer than two points and without WebGL. When the style does not load, `ready()` and
`refit()` reject and the element has `data-rm-state="error"`: wait for `ready()` before you print, and no blank map goes to paper.

## The credit

The map's data needs its credit on paper too. It is written in the corner of the map. `snapshot()` does not have it: put it
beside the picture. With `mapOptions: { attributionControl: false }` it is yours to place.
