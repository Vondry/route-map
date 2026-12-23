# The elevation profile

The heights of the route, its stops as dotted lines and its cautions as bands. Moving over it shows the km and height, and a dot
on the map. A picked stretch is drawn on the map and measured: length, climbing, descent, longest climb, steepest gradient.

A route without heights has no profile: its box stays empty.

## Picking a stretch

| | Move along the route | Pick a stretch | Drop it |
|---|---|---|---|
| Mouse | move over it | drag, or click between two stops | click in it, the clear button, Esc |
| Touch | one finger | two fingers, or tap between two stops | tap in it, the clear button |
| Keyboard | arrow keys, Page Up / Down, Home, End | the same with Shift, or Enter between two stops | Esc |

A vertical swipe scrolls the page. The longest climb and the steepest gradient are buttons: a click marks that piece on the map
and the profile, another one returns to the stretch.

## Its elements

`mountRouteMap` makes them in the element you give. With `createRouteMap` or `createElevationProfile` they are yours:

```html
<div id="hover">&nbsp;</div>
<svg id="profile" style="display: block; width: 100%; height: 110px; touch-action: pan-y"></svg>
<div><span id="status" aria-live="polite"></span> <button id="clear" type="button" hidden><span aria-hidden="true">✕</span></button></div>
```

| Element | Without it |
|---|---|
| `svg` | required |
| `hover`, the km and height under the pointer | the profile is a still picture |
| `status`, the stretch's figures or the hint how to pick one | no stretch can be picked |
| `clearButton` | no stretch can be picked |

Give `status` `aria-live="polite"`, but not `hover`, which changes with every move. A clear button with only an icon gets its
name from the library. The profile follows the size of its `svg` by itself.

`profileIn(element)` makes the same elements as `mountRouteMap` and returns them, ready for `show(data, { profile })`.

## The profile alone

Beside a map of your own, or without one:

```ts
import { createElevationProfile } from '@tomvondracek/route-map';

const profile = createElevationProfile(svg, data, { hover, status, clearButton, language: 'en' });

profile?.on('hover', (km) => { /* km under the pointer, or null */ });
profile?.on('select', (stretch, fit) => { /* { a, b } in km, or null */ });
```

It returns `null` for a route without heights. Methods: `on`, `select(stretch, fit?)`, `stretch()`, `clear()` (drops the stretch
without a `select` event), `redraw()`, `destroy()`. To draw the stretch on your map use
[`paintSelection`](building-blocks.md#a-picked-stretch).

Options besides the elements: `locale`, `language`, `format`, `translator`, `noteTypes`, `climb`, `steepWindow`, `classes`,
`attrs` and `dismissTooltip` as on [the route map](route-map.md#options), and

| Option | Default | |
|---|---|---|
| `climbColor` | `var(--rm-climb, #1b1f1a)` | the marked climb on the profile. On a route map it is `look.selection.climbColor` |
| `pointer` | the device's | `'fine'` or `'coarse'`: whether the hint speaks of the mouse or of fingers |

## What counts as a climb

The longest piece that averages at least `minGrade` %, never drops more than `maxDrop` metres below its highest point so far, and
gains at least `minGain` metres:

```ts
createRouteMap(element, { lib: maplibregl, climb: { minGrade: 5, maxDrop: 10, minGain: 50 } });
```

The default, 3.5 %, 10 m and 30 m, was chosen on 52 stretches of real cycling routes. The steepest gradient is measured over
`steepWindow` km (0.2): over less, the noise of the heights shows; over more, short walls disappear.

## Explanations

Each figure explains itself in a `title`. For tooltips of your own return their attributes, and close them when asked:

```ts
createRouteMap(element, {
  lib: maplibregl,
  attrs: { tooltip: (text, extra) => ({ 'data-tooltip': extra ? `${text}: ${extra.note}` : text }) },
  dismissTooltip: () => closeMyTooltip(),
});
```

`extra` comes with the two climb buttons: `rows` of label and value, and a `note`. Screen readers get the explanations either way.
