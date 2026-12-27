import { describe, expect, it, vi } from 'vitest';
import { nearestOn } from '../../src/nearest.js';
import type { LinePoint } from '../../src/types.js';

describe('nearestOn', () => {
  it('the same point as trying each, also with places passed again and points all over the Earth', () => {
    let seed = 5;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const rad = (deg: number) => (deg * Math.PI) / 180;
    const xyz = (lng: number, lat: number) => [Math.cos(rad(lat)) * Math.cos(rad(lng)), Math.cos(rad(lat)) * Math.sin(rad(lng)), Math.sin(rad(lat))];
    for (let n = 0; n < 300; n++) {
      const size = [0.01, 1, 360][n % 3]!;
      const place = () => [random() * size, random() * Math.min(size, 180)] as const;
      const line = Array.from({ length: 1 + (n % 90) }, (_, i): LinePoint => {
        const [lng, lat] = place().map((v) => (n % 2 ? Math.round((v / size) * 10) / 10 * size : v)); // half on a coarse grid
        return [lng!, lat!, null, i];
      });
      const nearest = nearestOn(line);
      for (let k = 0; k < 10; k++) {
        const goal = place();
        const distances = line.map(([lng, lat]) => { const [a, b] = [xyz(lng, lat), xyz(...goal)]; return (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2; });
        expect(nearest(...goal), `line ${n}, search ${k}`).toBe(distances.indexOf(Math.min(...distances)));
      }
    }
  });

  it('a search looks at a small part of the points', () => {
    let reads = 0;
    const Numbers = Float64Array;
    vi.stubGlobal('Float64Array', function counted(length: number) {
      return new Proxy(new Numbers(length), {
        get(target, key) { reads++; const value = Reflect.get(target, key, target); return typeof value === 'function' ? value.bind(target) : value; },
      });
    });
    const n = 20_000;
    // laps, noisy: neighbours in the line are not the nearest in the place
    const line = Array.from({ length: n }, (_, i): LinePoint =>
      [16 + Math.cos(i / 60) / 50 + Math.sin(i * 7) / 1e4, 49 + Math.sin(i / 60) / 80 + Math.cos(i * 3) / 1e4, null, i]);
    const nearest = nearestOn(line);
    vi.unstubAllGlobals();
    expect(reads, 'the points are read from the counted array').toBeGreaterThan(n);
    reads = 0;
    for (let i = 0; i < 500; i++) {
      const [lng, lat] = line[(i * 37) % n]!;
      nearest(lng + Math.sin(i) / 2000, lat + Math.cos(i * 3) / 2000); // up to some 50 m beside it
    }
    expect(reads / 500).toBeLessThan(n / 20); // each point tried: 3 n
  });

  it('thousands of places in the middle of a circular course take no time; one beside the line is found after them too', () => {
    const n = 40_000;
    const line = Array.from({ length: n }, (_, i): LinePoint => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n), null, i]);
    const nearest = nearestOn(line);
    const search = (from: number, to: number) => {
      const start = performance.now();
      for (let i = from; i < to; i++) nearest((i % 100) * 1e-6, Math.floor(i / 100) * 1e-6); // each point is as far as the others
      return performance.now() - start;
    };
    search(0, 50); // (compiled by now)
    const each = search(50, 100) / 50; // these look at every point: the measure for this computer
    const all = search(100, 6100);
    for (const i of [1, 777, 12_345, 39_999]) expect(nearest(line[i]![0] * 1.000001, line[i]![1] * 1.000001)).toBe(i);
    expect(all / each, 'as many searches of every point').toBeLessThan(1500); // it was 6000
  });

  it('points in an order made to slow the sorting down take no time', () => {
    // the point in the middle of what is left to sort is the lowest of it, each time
    const n = 80_000;
    const at = Uint32Array.from({ length: n }, (_, i) => i);
    const rank = new Float64Array(n).fill(-1);
    let next = 0;
    for (let lo = 0; lo <= (n - 1) >> 1; lo++) {
      const middle = (lo + n - 1) >> 1;
      rank[at[middle]!] = next++;
      [at[lo], at[middle]] = [at[middle]!, at[lo]!];
    }
    const line = Array.from(rank, (r, i): LinePoint => [179 - (178 * (r < 0 ? next++ : r)) / n, 0, null, i]);
    const time = (points: LinePoint[]) => { const start = performance.now(); nearestOn(points); return performance.now() - start; };
    const sorted = [...line].sort((a, b) => a[0] - b[0]);
    time(sorted); // (compiled by now)
    expect(time(line) / time(sorted), 'times as long as in order').toBeLessThan(20); // it was over 100
    const nearest = nearestOn(line);
    expect(nearest(line[4321]![0], 0)).toBe(4321);
  });
});
