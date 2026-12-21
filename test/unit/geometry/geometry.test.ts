import { describe, expect, it } from 'vitest';
import {
  arrowCount, arrowPlaces, fitFrame, indexAt, longestClimb, pointAt, pxPerKm, simplify, slice, stretchMeter,
} from '../../../src/geometry/index.js';
import type { LinePoint, RouteData } from '../../../src/types.js';

const line: LinePoint[] = [
  [16, 49, 400, 0],
  [16.01, 49, 410, 1],
  [16.02, 49, 460, 2],
  [16.03, 49, 455, 3],
  [16.04, 49, 500, 4],
];

describe('line', () => {
  it('indexAt finds the last row at or before k, 0 before the first', () => {
    expect(indexAt(line, -1, 3)).toBe(0);
    expect(indexAt(line, 1.5, 3)).toBe(1);
    expect(indexAt(line, 4, 3)).toBe(4);
    expect(indexAt([], 1, 3)).toBe(0);
  });

  it('pointAt interpolates and clamps to the ends', () => {
    expect(pointAt(line, 1.5)[0]).toBeCloseTo(16.015);
    expect(pointAt(line, -5)).toEqual([16, 49]);
    expect(pointAt(line, 99)).toEqual([16.04, 49]);
    expect(pointAt([[1, 2, null, 0]], 3)).toEqual([1, 2]);
  });

  it('slice keeps the inner points and interpolates the ends', () => {
    const s = slice(line, 0.5, 2.5);
    expect(s).toHaveLength(4);
    expect(s[0]![0]).toBeCloseTo(16.005);
    expect(s[3]![0]).toBeCloseTo(16.025);
  });

  it('pxPerKm doubles with each zoom step', () => {
    expect(pxPerKm(11, 49) / pxPerKm(10, 49)).toBeCloseTo(2);
  });
});

describe('climbs', () => {
  it('finds none on flat rows or with a gain below the rule', () => {
    expect(longestClimb([[0, 0, 400, 0], [0, 0, 401, 1]])).toBeNull();
    expect(longestClimb(line.map((p) => [p[0], p[1], p[2]!, p[3]] as const), { minGrade: 1, maxDrop: 10, minGain: 1000 })).toBeNull();
  });

  it('a drop over maxDrop ends a climb', () => {
    const rows = [[0, 0, 400, 0], [0, 0, 460, 1], [0, 0, 430, 1.2], [0, 0, 520, 2]] as const;
    expect(longestClimb(rows, { minGrade: 3, maxDrop: 10, minGain: 30 })).toMatchObject({ from: 0, to: 1, gain: 60 });
    expect(longestClimb(rows, { minGrade: 3, maxDrop: 50, minGain: 30 })).toMatchObject({ from: 0, to: 2, gain: 120 });
  });

  it('stretchMeter is null without heights, measures without ascent or hysteresis given', () => {
    expect(stretchMeter({ line: [[0, 0, null, 0], [0, 0, null, 1]] })).toBeNull();
    const m = stretchMeter({ line })!(0, 4);
    expect(m.up).toBe(105);
    expect(m.down).toBe(5);
    expect(m.max).toBeGreaterThan(4);
    const short = stretchMeter({ line })!(1, 1.1);
    expect(short.max).toBeNull();
    expect(short.maxTo).toBeNull();
  });
});

describe('arrows', () => {
  const data: Pick<RouteData, 'line' | 'length' | 'bbox'> = { line, length: 4, bbox: [16, 49, 16.04, 49] };

  it('arrowCount never goes under min', () => {
    expect(arrowCount(data, 1)).toBe(3);
    expect(arrowCount(data, 20, { spacing: 100, min: 1 })).toBeGreaterThan(100);
  });

  it('a piece with no clear place gets no arrow, and its place is forgotten', () => {
    const places = arrowPlaces(data, 2, { tiers: [0] });
    expect(places.at(0, () => true, () => true)).toHaveLength(2);
    expect(places.at(0, () => true, () => false)).toEqual([]);
    expect(places.at(0, () => false, () => true)).toEqual([]);
    expect(places.maxLevel).toBe(9);
    expect(places.bearing(0, 1)).toBeCloseTo(90);
  });
});

describe('frame', () => {
  it('frames the bbox with the longer side `size`, north up', () => {
    const f = fitFrame([16, 49, 17, 49.5]);
    expect(f.width).toBeCloseTo(1000);
    expect(f.height).toBeLessThan(1000);
    expect(f.project(16, 49.5)).toEqual([0, 0]);
    const [x, y] = f.percent(17, 49);
    expect(x).toBeCloseTo(100);
    expect(y).toBeCloseTo(100);
  });

  it('a degenerate bbox does not divide by zero', () => {
    const f = fitFrame([16, 49, 16, 49]);
    expect(Number.isFinite(f.width)).toBe(true);
  });

  it('simplify keeps the ends and the corners only', () => {
    expect(simplify([[0, 0], [1, 0.1], [2, 0], [2, 5]], 0.5)).toEqual([0, 2, 3]);
    expect(simplify([[0, 0], [1, 1]], 1)).toEqual([0, 1]);
    expect(simplify([[0, 0], [0, 0], [0, 0]], 0.1)).toEqual([0, 2]);
  });
});
