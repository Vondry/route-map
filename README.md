# @tomvondracek/route-map

Headless route maps for [MapLibre GL JS](https://maplibre.org): the route line, arrows of the riding direction, km
labels, the names of the places on the route, an elevation profile where a stretch can be picked (mouse or two fingers),
and one map kept across page swaps. Built for the cycling race
[Zlaté kolo Vysočiny](https://zlatekolovysociny.cz), usable by any project.

- **Your MapLibre.** `maplibre-gl` (5 or 6) is a peer dependency, passed in: the library ships none of it.
- **Your CSS.** Unstyled markup with `data-part` / `data-state` attributes, an optional class map per part (Tailwind,
  BEM, anything), every part replaceable.
- **Your language.** One flat `locale` dictionary in MapLibre's own format translates MapLibre's controls and the
  library's texts together; numbers follow `Intl`.
- **Small.** ESM, tree-shakeable, no dependencies.

> Work in progress: the API below is being extracted from the race's website. Not published yet.

## Install

```sh
npm install @tomvondracek/route-map maplibre-gl
```

## Development

```sh
npm run dev      # the examples, with OpenFreeMap tiles
npm run check    # lint, types, unit tests with coverage, build, package shape, size
npm run e2e      # Playwright, headless: Chromium, WebKit, Firefox, desktop and touch, offline fixtures
```

## License

MIT
