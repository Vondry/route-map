# Styling

The library's markup has no look. `styles.css` holds behaviour only, inside `:where()`, so any rule of yours wins. There are
three ways to style the parts, and they mix. New here? Copy [the starter CSS](getting-started.md#the-starter-css) first.

## CSS on the parts

Every element has `data-part`:

```css
[data-part="pin"][data-type="food"] { background: #b51108 }
[data-part="profile-status"][data-state="empty"] { color: #666 }
[data-part="climb-button"][aria-pressed="true"] { background: #1b1f1a; color: #fff }
```

| Part | Element |
|---|---|
| `pin` | a note's marker, with `data-type`: the note's type |
| `popup` | a note's popup content |
| `arrow`, `arrow-icon` | an arrow; its icon is turned along the road |
| `km-label` | a km label |
| `dot` | the dot on the map under the profile's pointer |
| `profile` | the profile's `svg` |
| `profile-area`, `profile-line` | the heights |
| `profile-stop`, `profile-caution`, `profile-axis` | stops, cautions, the km along the bottom |
| `profile-cursor`, `profile-point` | the place under the pointer |
| `profile-selection`, `profile-shade`, `profile-edge` | the picked stretch |
| `profile-mark`, `profile-mark-line` | the climb marked in it |
| `profile-hover` | the line of text for the pointer |
| `profile-footer`, `profile-status`, `profile-clear`, `profile-clear-icon` | the line for the stretch, with `data-state` (`empty`, `selected`), and its clear button |
| `stretch`, `stretch-title`, `stretch-names`, `stretch-range`, `stretch-length`, `stretch-length-label`, `stretch-length-value` | the stretch's heading |
| `figures`, `figure`, `figure-value`, `figure-label`, `separator` | its figures |
| `climb-button`, `climb-value`, `climb-inline-label` | the climb buttons, with `aria-pressed` |
| `sr-only` | text for screen readers, hidden by its own style |

## Classes per part

For Tailwind, BEM or anything else:

```ts
mountRouteMap(element, {
  lib: maplibregl,
  data,
  classes: {
    pin: 'size-6 rounded-full border-2 border-white bg-slate-900 data-[type=food]:bg-emerald-700',
    'km-label': 'ride-map__km',
  },
});
```

TypeScript knows the names (`Classes`, `Part`). Let Tailwind scan the file the classes are in.

## Your own markup

A `render` hook draws a part itself: `pin`, `popup`, `arrow` or `kmLabel`.

```ts
createRouteMap(element, {
  lib: maplibregl,
  render: {
    pin: (note, title) => {
      const pin = document.createElement('button');
      pin.className = 'pin';
      pin.append(icons[note.type] ?? '•'); // a string is added as text
      return pin;
    },
    arrow: (color) => `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M9 2 15 14H3Z" fill="${color}"/></svg>`,
  },
});
```

> [!WARNING]
> A string is parsed as HTML. Titles, places and types come from the route's data, and a visitor's GPX file can carry markup in
> them. Never put them into such a string: build an element, as `pin` does above.

The library adds `data-part`, the classes, and a name for screen readers. An arrow points up in its own picture; the library turns it.

## Colours

The profile and the arrows read custom properties. Set them on the container or on `:root`:

| Property | Default | |
|---|---|---|
| `--rm-surface` | `#fff` | the page's background: the shade beside the stretch, the ring of the point |
| `--rm-ink` | `#1b1f1a` | the cursor and the stops |
| `--rm-ink-2` | `#555` | the km under the profile |
| `--rm-stroke` | `#d5d8d2` | the profile's base line |
| `--rm-caution` | `#ffce00` | cautions on the profile |
| `--rm-climb` | `#1b1f1a` | the marked climb, for a profile used alone |
| `--rm-dot` | the route's colour | the dot on the map |
| `--rm-arrow-fill` | `#fff` | the arrows |
| `--rm-arrow-stroke` | the route's colour | their outline |

The library sets `--rm-route-color`, the route's colour, on the map's container, and `--rm-arrow-delay` on each arrow.

A dark page:

```css
@media (prefers-color-scheme: dark) {
  :root { --rm-surface: #14171a; --rm-ink: #f2f4f1; --rm-ink-2: #aab0a8; --rm-stroke: #3a403a }
}
```

The map itself is a MapLibre style: give a dark one as `styleUrl`, or [switch to it later](route-map.md#another-map-style).

## The route's look

What is drawn inside the map takes no CSS. `look` changes any part of the default:

```ts
createRouteMap(element, {
  lib: maplibregl,
  look: { lineWidth: 6, casing: { color: '#111' }, arrows: { spacing: 250, min: 4 }, padding: 24 },
});
```

| Part | Default | |
|---|---|---|
| `lineWidth` | `5` | px |
| `casing` | `{ color: '#ffffff', width: 9, opacity: 0.95 }` | the line under the route |
| `arrows` | `{ spacing: 350, min: 3 }` | one arrow per `spacing` px of the route in view, at least `min` |
| `caution` | `{ color: '#ffce00', base: '#1b1f1a', width: 9, dash: [0.9, 0.9] }` | the stripes over a dangerous stretch |
| `selection` | `{ casingWidth: 13, lineWidth: 8, dimOpacity: 0.35, climbColor: '#1b1f1a' }` | the picked stretch; `dimOpacity` is for the rest of the route |
| `places` | `{ font: 'Noto Sans Regular', townFont: 'Noto Sans Bold', size: 11, townSize: 12.5, color: '#1b1f1a', halo: '#ffffff', haloWidth: 1.5, padding: 6 }` | place names. The fonts must be ones your map style serves |
| `padding` | `40` | px around the route when the map frames it |

The route's own colour is `data.color`.
