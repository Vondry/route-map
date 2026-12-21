import { describe, expect, it } from 'vitest';
import {
  arrowCount, arrowPlaces, DEFAULT_ARROW_SPACING, DEFAULT_CLIMB_RULE, indexAt, longestClimb, pointAt, stretchMeter,
  type ArrowClear, type HeightRow,
} from '../../../src/geometry/index.js';
import { expectClose, golden, route, ROUTES } from '../fixtures.js';

/** The deterministic stand-in for the map's collision checks that scripts/make-golden.mjs recorded with. */
const clearFor = (length: number, count: number): ArrowClear => (km, placed, tier) => {
  const apart = length / count / 3;
  if (placed.some((q) => Math.abs(q - km) < apart)) return false;
  if (tier === 0) return Math.floor(km * 10) % 3 !== 0;
  if (tier === 1) return Math.floor(km * 10) % 5 !== 0;
  return true;
};

describe.each(ROUTES)('%s computes what the original code computed', (name) => {
  const data = route(name);
  const g = golden(name);

  it('keeps the climb rule', () => {
    expect({ MIN_GRADE: DEFAULT_CLIMB_RULE.minGrade, MAX_DROP_M: DEFAULT_CLIMB_RULE.maxDrop, MIN_GAIN_M: DEFAULT_CLIMB_RULE.minGain }).toEqual(g.climb);
  });

  it('pointAt / indexAt', () => {
    expectClose(g.at.map(([k]: [number]) => [k, pointAt(data.line, k)]), g.at);
    expectClose(g.indexAt.map(([k]: [number]) => [k, indexAt(data.line, k, 3)]), g.indexAt);
  });

  it('stretchMeter: whole route, each stage, any range', () => {
    const meter = stretchMeter(data)!;
    expect(meter).not.toBeNull();
    for (const { a, b, m } of g.meter) expectClose(meter(a, b), m, `meter(${a}, ${b})`);
  });

  it('longestClimb of the whole line', () => {
    const pts = data.line.filter((p) => p[2] != null) as unknown as HeightRow[];
    expectClose(longestClimb(pts), g.longestClimb);
  });

  it('arrowCount', () => {
    for (const [zoom, count] of g.arrowCount) expect(arrowCount(data, zoom, DEFAULT_ARROW_SPACING), `zoom ${zoom}`).toBe(count);
  });

  it('arrowPlaces: zooming in and out keeps places, a part of the route in view', () => {
    for (const [count, expected] of Object.entries(g.arrows) as [string, { levels: { level: number; kms: number[]; bearings: number[] }[]; half: number[] }][]) {
      const places = arrowPlaces(data, Number(count));
      const clear = clearFor(data.length, Number(count));
      const levels = expected.levels.map(({ level }) => {
        const kms = places.at(level, () => true, clear);
        return { level, kms, bearings: kms.map((k) => places.bearing(level, k)) };
      });
      expectClose(levels, expected.levels, `count ${count}`);
      const mid = (data.bbox[0] + data.bbox[2]) / 2;
      expectClose(places.at(1, ([lng]) => lng < mid, clear), expected.half, `count ${count} half`);
    }
  });
});
