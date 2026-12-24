/**
 * Records the golden outputs of the code this library was extracted from (zlatekolovysociny.cz,
 * public/theme/zkv/js/route-profile.js), so the TypeScript port is proven to compute the same.
 *
 *   node scripts/make-golden.mjs <route-profile.js> <page.html>...
 *
 * Each page's `#route-data` becomes test/fixtures/routes/<name>.json (the input), its outputs
 * test/fixtures/golden/<name>.json. Run once, at the extraction in December 2026: the fixtures are committed, and the
 * script stays to say where they come from.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const [source, ...pages] = process.argv.slice(2);
if (!source || !pages.length) {
  console.error('usage: node scripts/make-golden.mjs <route-profile.js> <page.html>...');
  process.exit(1);
}

// the module's internals, exported for the recording
const code = `${await readFile(source, 'utf8')}\nexport { at, indexAt, longestClimb, routeMeter, arrowPlaces, arrowCount, CLIMB };\n`;
const folder = await mkdtemp(join(tmpdir(), 'route-profile-golden-')); // its own, which nobody else can have prepared
let old;
try {
  const copy = join(folder, 'route-profile.mjs');
  await writeFile(copy, code);
  old = await import(pathToFileURL(copy).href);
} finally {
  await rm(folder, { recursive: true });
}

const out = new URL('../test/fixtures/', import.meta.url);
await mkdir(new URL('routes/', out), { recursive: true });
await mkdir(new URL('golden/', out), { recursive: true });

const round = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'number' ? Number(v.toPrecision(12)) : v)));

/** The stretches between the refreshment stops, as the profile offers them (route-profile.js bind()). */
function stages(data) {
  const total = data.length;
  const food = data.notes.filter((n) => (n.type === 'food' || n.type === 'drink') && n.km != null);
  const stops = [...food].sort((p, q) => p.km - q.km).filter((n, i, all) => n.km > 0.05 && n.km < total - 0.05 && (i === 0 || n.km - all[i - 1].km > 0.05));
  const bounds = [0, ...stops.map((n) => n.km), total];
  return bounds.slice(0, -1).map((a, i) => [a, bounds[i + 1]]);
}

/** A deterministic stand-in for the map's collision checks: some places are taken in the lower tiers. */
const clearFor = (data, count) => (km, placed, tier) => {
  const apart = data.length / count / 3;
  if (placed.some((q) => Math.abs(q - km) < apart)) return false;
  if (tier === 0) return Math.floor(km * 10) % 3 !== 0;
  if (tier === 1) return Math.floor(km * 10) % 5 !== 0;
  return true;
};

for (const page of pages) {
  const html = await readFile(page, 'utf8');
  const json = html.match(/<script type="application\/json" id="route-data">([\s\S]*?)<\/script>/)?.[1];
  if (!json) throw new Error(`${page}: no #route-data`);
  const data = JSON.parse(json);
  const name = basename(page, '.html');

  const samples = Array.from({ length: 51 }, (_, i) => (data.length * i) / 50);
  const meter = old.routeMeter(data);
  const ranges = [[0, data.length], ...stages(data), [data.length * 0.1, data.length * 0.35], [data.length * 0.5, data.length * 0.52]];
  const pts = data.line.filter((p) => p[2] != null);

  const arrows = {};
  for (const count of [3, 5, 8]) {
    const places = old.arrowPlaces(data, count);
    const clear = clearFor(data, count);
    const levels = [];
    // 0 → 1 → 2 → 1 → 0: zooming in and out again (the places kept from the level before)
    for (const level of [0, 1, 2, 1, 0]) {
      const kms = places.at(level, () => true, clear);
      levels.push({ level, kms, bearings: kms.map((k) => places.bearing(level, k)) });
    }
    // only the first half of the route in view
    const half = places.at(1, ([lng]) => lng < (data.bbox[0] + data.bbox[2]) / 2, clear);
    arrows[count] = { levels, half };
  }

  const golden = {
    climb: old.CLIMB,
    at: samples.map((k) => [k, old.at(data, k)]),
    indexAt: samples.map((k) => [k, old.indexAt(data.line, k, 3)]),
    meter: meter ? ranges.map(([a, b]) => ({ a, b, m: meter(a, b) })) : null,
    longestClimb: old.longestClimb(pts),
    arrowCount: [7, 8, 9, 10, 11, 12].map((zoom) => [zoom, old.arrowCount(data, zoom)]),
    arrows,
  };

  await writeFile(new URL(`routes/${name}.json`, out), `${JSON.stringify(data)}\n`);
  await writeFile(new URL(`golden/${name}.json`, out), `${JSON.stringify(round(golden), null, 1)}\n`);
  console.log(name, 'stages', ranges.length - 3, 'line', data.line.length);
}
