import type { BBox } from '../types.js';

const mercatorY = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

export interface Frame {
  /** The box's size in units, the longer side `size`: give the placeholder this aspect ratio. */
  width: number;
  height: number;
  /** A point in units of the box, x to the right, y down. */
  project(lng: number, lat: number): [x: number, y: number];
  /** The same in per cent of the box (for absolutely positioned pins). */
  percent(lng: number, lat: number): [x: number, y: number];
}

/**
 * The bounding box as a map frames it (Web Mercator, MapLibre's fitBounds): a placeholder drawn in this frame and fitted
 * into the map's box minus its padding shows the route exactly where the map will draw it — no jump when it fades in.
 */
export function fitFrame(bbox: BBox, size = 1000): Frame {
  const [west, south, east, north] = bbox;
  const top = mercatorY(north);
  const w = Math.max(east - west, 1e-9);
  const h = Math.max(top - mercatorY(south), 1e-9);
  const k = size / Math.max(w, h);
  const width = w * k;
  const height = h * k;
  const project = (lng: number, lat: number): [number, number] => [(lng - west) * k, (top - mercatorY(lat)) * k];
  return {
    width,
    height,
    project,
    percent(lng, lat) {
      const [x, y] = project(lng, lat);
      return [(x / width) * 100, (y / height) * 100];
    },
  };
}

const segmentDistance = ([px, py]: readonly number[], [ax, ay]: readonly number[], [bx, by]: readonly number[]): number => {
  const dx = bx! - ax!;
  const dy = by! - ay!;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px! - ax!) * dx + (py! - ay!) * dy) / len2)) : 0;
  return Math.hypot(px! - (ax! + t * dx), py! - (ay! + t * dy));
};

/** Douglas–Peucker: the indexes of the points to keep so no point is further than `tolerance` from the thinned line. */
export function simplify(points: readonly (readonly number[])[], tolerance: number): number[] {
  const n = points.length;
  if (n < 3) return points.map((_, i) => i);
  const keep = new Array<boolean>(n).fill(false);
  keep[0] = true;
  keep[n - 1] = true;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let max = 0;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(points[i]!, points[a]!, points[b]!);
      if (d > max) { max = d; index = i; }
    }
    if (index >= 0 && max > tolerance) {
      keep[index] = true;
      stack.push([a, index], [index, b]);
    }
  }
  return keep.flatMap((k, i) => (k ? [i] : []));
}
