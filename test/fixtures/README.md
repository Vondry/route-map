# Test fixtures

- `routes/*.json` — real route data (the `#route-data` of zlatekolovysociny.cz's /trasy/50, /trasy/100, /trasy/200
  and one route variant), as the race's server pipeline computes it from a GPX file. The place names come from
  OpenStreetMap via OpenFreeMap (© OpenStreetMap contributors, ODbL).
- `golden/*.json` — what the code this library was extracted from computed for them (`scripts/make-golden.mjs`): the
  unit tests require the TypeScript port to compute the same.
- `style.json` — the e2e tests' offline map style (`scripts/make-style.mjs`): no tiles, a background and labels of the
  routes' places as inline GeoJSON, so label collisions and localisation are real.
- `fonts/` — Noto Sans Regular and Bold glyphs (0–511) from OpenFreeMap's font server; Noto is under the SIL Open
  Font License 1.1.

The examples' dev server serves this folder at its root (examples/vite.config.ts): /style.json, /routes/…, /fonts/….
