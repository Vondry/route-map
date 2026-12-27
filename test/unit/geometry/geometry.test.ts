import { describe, expect, it } from 'vitest';
import {
  arrowCount, arrowPlaces, fitFrame, indexAt, longestClimb, pointAt, pxPerKm, simplify, slice, stretchMeter,
  type Climb, type ClimbRule, type HeightRow,
} from '../../../src/geometry/index.js';
import { fromCoordinates } from '../../../src/input.js';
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

  it('the same climb as walking up from every row, on rough made-up routes', () => {
    // the definition, word for word: every start, every end
    const everyRow = (rows: readonly HeightRow[], rule: ClimbRule) => {
      let best: Climb | null = null;
      for (let i = 0; i < rows.length; i++) {
        const [, , low, from] = rows[i]!;
        let top = low;
        for (let j = i + 1; j < rows.length; j++) {
          const [, , ele, to] = rows[j]!;
          if (ele < low || top - ele > rule.maxDrop) break;
          if (ele < top) continue;
          top = ele;
          const [len, gain] = [to - from, ele - low];
          if (len <= (best?.len ?? 0) || gain < rule.minGain) continue;
          const avg = gain / (len * 10);
          if (avg >= rule.minGrade) best = { from, to, len, gain, avg };
        }
      }
      return best;
    };
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let found = 0;
    for (let n = 0; n < 400; n++) {
      let [ele, km, slope] = [400, 0, 0];
      const rows: HeightRow[] = Array.from({ length: 150 }, () => {
        if (random() < 0.08) slope = (random() - 0.4) * 12;
        km += random() < 0.05 ? 0 : random() * 0.1; // some rows at the same km
        ele += slope + (random() - 0.5) * 6;
        return [0, 0, n % 2 ? Math.round(ele) : ele, km];
      });
      const rule = { minGrade: [0, 2, 3.5, 8][n % 4]!, maxDrop: [0, 5, 10, 40][(n >> 2) % 4]!, minGain: [0, 10, 30][n % 3]! };
      const expected = everyRow(rows, rule);
      if (expected) found++;
      expect(longestClimb(rows, rule), `route ${n}`).toEqual(expected);
    }
    expect(found).toBeGreaterThan(100);
  });

  it('a long recording is read about once, not once per row (it is measured at every frame of a drag)', () => {
    const n = 5000;
    const shapes: Record<string, (i: number) => number> = {
      'a steady climb': (i) => i * 0.15,
      'a false flat': (i) => i * 0.04,
      'a false flat, a dip, a pass': (i) => (i < 4000 ? i * 0.04 : i < 4020 ? 160 - (i - 4000) * 2 : 120 + (i - 4020) * 0.2),
      'rolling hills': (i) => 150 * Math.sin(i / 300) + Math.sin(i / 9),
      'gentle hills with the noise of a GPS': (i) => 30 * Math.sin(i / 700) + Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 * 2,
      'steep, but under the least gain': (i) => (i * 29) / n,
    };
    const step = (name: string) => (name.startsWith('steep') ? 0.7 / n : 0.0022); // km from row to row
    for (const [name, height] of Object.entries(shapes)) {
      let reads = 0;
      const rows = new Proxy(Array.from({ length: n }, (_, i): HeightRow => [0, 0, 300 + height(i), i * step(name)]), {
        get(target, key, receiver) { if (typeof key === 'string' && /^\d+$/.test(key)) reads++; return Reflect.get(target, key, receiver); },
      });
      longestClimb(rows);
      expect.soft(reads, name).toBeLessThan(40 * n); // walking up from every row: up to n² / 2 = 2500 n
    }
  });

  it('a drop over maxDrop ends a climb', () => {
    const rows = [[0, 0, 400, 0], [0, 0, 460, 1], [0, 0, 430, 1.2], [0, 0, 520, 2]] as const;
    expect(longestClimb(rows, { minGrade: 3, maxDrop: 10, minGain: 30 })).toMatchObject({ from: 0, to: 1, gain: 60 });
    expect(longestClimb(rows, { minGrade: 3, maxDrop: 50, minGain: 30 })).toMatchObject({ from: 0, to: 2, gain: 120 });
  });

  it('the steepest bit of a hostile recording is measured in a bounded number of steps', () => {
    // 100 jumps between two ends of the Earth: 2 million km, 40 million steps of 50 m
    let reads = 0;
    const counted = Array.from({ length: 101 }, (_, i) => new Proxy([i % 2 ? 180 : 0, 0, i % 7, i * 20_015] as LinePoint, { get(row, key) { if (key === '3') reads++; return Reflect.get(row, key); } }));
    const meter = stretchMeter({ line: counted })!;
    reads = 0;
    const m = meter(0, 100 * 20_015);
    expect(m.max).not.toBeNull();
    expect(reads).toBeLessThan(1_000_000);
    // an ordinary stretch keeps its step; a step of 0 ends too
    const real = stretchMeter({ line })!(0, 4);
    expect(real.maxFrom! / 0.05).toBeCloseTo(Math.round(real.maxFrom! / 0.05), 6);
    expect(stretchMeter({ line }, { steepStep: 0 })!(0, 4).max).toBeGreaterThanOrEqual(real.max!);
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

  it('a thousand laps in one place: a small part of the places is tried, the way home keeps its arrows', () => {
    const laps = Array.from({ length: 50_000 }, (_, i) => [16 + Math.cos(i / 8) / 1000, 49 + Math.sin(i / 8) / 1500]);
    const home = Array.from({ length: 50 }, (_, i) => [16.001 + i / 1000, 49]);
    const race = fromCoordinates([...laps, ...home]);
    const lapsEnd = race.line[laps.length]![3];
    const places = arrowPlaces(race, 150);
    // a map of 800 × 600 px, five zoom levels closer than the whole route, the laps on its left
    const perDegree = 200_000;
    const at = ([lng, lat]: readonly [number, number]) => [(lng - 16) * perDegree + 250, (49 - lat) * perDegree * 1.5 + 300] as const;
    const shown = ([x, y]: readonly [number, number]) => x > 13 && x < 787 && y > 13 && y < 587;
    let tried = 0;
    const clear = (km: number, placed: readonly number[]) => {
      tried++;
      const [x, y] = at(pointAt(race.line, km));
      return shown([x, y]) && placed.every((k) => { const [a, b] = at(pointAt(race.line, k)); return Math.hypot(a - x, b - y) >= 48; });
    };
    const place = () => places.at(5, (lngLat) => shown(at(lngLat)), clear);
    const arrows = place();
    expect(tried).toBeLessThan(30_000); // it was some 700,000
    expect(arrows.filter((km) => km < lapsEnd).length).toBeGreaterThan(5);
    expect(arrows.filter((km) => km > lapsEnd).length).toBeGreaterThan(0);
    expect(place(), 'they stay where they are').toEqual(arrows);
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
