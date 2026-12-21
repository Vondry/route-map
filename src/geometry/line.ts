import type { LinePoint } from '../types.js';

/** Index of the last row whose value in `column` is ≤ k (rows sorted by that column); 0 when k is before the first. */
export function indexAt(rows: readonly (readonly (number | null)[])[], k: number, column: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((rows[mid]![column] as number) <= k) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The position on the line at km k, interpolated linearly between its points; clamped to the line's ends. */
export function pointAt(line: readonly LinePoint[], k: number): [lng: number, lat: number] {
  const i = Math.min(indexAt(line, k, 3), Math.max(0, line.length - 2));
  const a = line[i]!;
  const b = line[i + 1] ?? a;
  const span = b[3] - a[3];
  const t = span > 0 ? Math.max(0, Math.min(1, (k - a[3]) / span)) : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** The line between km a and b: its own points, with the interpolated ends. */
export function slice(line: readonly LinePoint[], a: number, b: number): [number, number][] {
  const out: [number, number][] = [pointAt(line, a)];
  // the points strictly between a and b: from the first after a, found by halving, to the first at or after b
  for (let i = line.length ? indexAt(line, a, 3) : 0; i < line.length && line[i]![3] < b; i++) {
    if (line[i]![3] > a) out.push([line[i]![0], line[i]![1]]);
  }
  out.push(pointAt(line, b));
  return out;
}

/** Pixels per km on a Web Mercator map at this zoom and latitude (MapLibre's world is 512 px wide at zoom 0). */
export function pxPerKm(zoom: number, lat: number): number {
  return (512 * 2 ** zoom) / (40075 * Math.cos((lat * Math.PI) / 180));
}
