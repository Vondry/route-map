# Test fixtures

- `routes/*.json` — real route data (the `#route-data` of zlatekolovysociny.cz's /trasy/50, /trasy/100, /trasy/200
  and one route variant), as the race's server pipeline computes it from a GPX file. The place names come from
  OpenStreetMap via OpenFreeMap (© OpenStreetMap contributors, ODbL).
- `golden/*.json` — what the code this library was extracted from computed for them (`scripts/make-golden.mjs`): the
  unit tests require the TypeScript port to compute the same.
- `style.json` — the offline map style of the e2e tests (test/e2e/offline.ts serves everything under /__fixtures__/).
