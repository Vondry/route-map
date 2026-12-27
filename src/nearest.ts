import type { LinePoint } from './types.js';

const rad = (deg: number) => (deg * Math.PI) / 180;

/** A position as a point of the unit sphere: the nearest there is the nearest by great-circle distance. */
const onSphere = (lng: number, lat: number): [number, number, number] =>
  [Math.cos(rad(lat)) * Math.cos(rad(lng)), Math.cos(rad(lat)) * Math.sin(rad(lng)), Math.sin(rad(lat))];

/**
 * Points looked at by all the searches of a line, and by each once those are used up. A search looks at some dozens, but at
 * every point for a place as far from all of them (the middle of a circular course): a file made for it has thousands.
 */
const LOOKS = 5_000_000;
const LEAST_LOOKS = 500;

/**
 * Finds the line's point nearest to a position (its index; the first of several in one place). The points are put into a
 * k-d tree once, so a search for a place by the route looks at a few of them: a GPX file may have thousands of waypoints
 * and a long recording. (In a file made to take long, a point about as near.)
 */
export function nearestOn(line: readonly LinePoint[]): (lng: number, lat: number) => number {
  const at = new Float64Array(line.length * 3);
  const places = new Set<string>();
  const first: number[] = [];
  line.forEach(([lng, lat], i) => {
    at.set(onSphere(lng, lat), i * 3);
    const place = `${lng},${lat}`;
    if (!places.has(place)) { places.add(place); first.push(i); }
  });
  // the tree: the middle of each piece splits it, those lower on the piece's axis before it, the higher after it
  const tree = Uint32Array.from(first);
  const value = (node: number, axis: number) => at[tree[node]! * 3 + axis]!;
  const split = (from: number, to: number, axis: number) => {
    if (from >= to) return;
    const middle = (from + to) >> 1;
    const next = (axis + 1) % 3;
    for (let [lo, hi] = [from, to]; lo < hi;) { // quickselect
      const pivot = value(lo + Math.floor(Math.random() * (hi - lo + 1)), axis); // at random: no file can be made to have the worst one each time
      let [i, j] = [lo, hi];
      while (i <= j) {
        while (value(i, axis) < pivot) i++;
        while (value(j, axis) > pivot) j--;
        if (i <= j) { const kept = tree[i]!; tree[i++] = tree[j]!; tree[j--] = kept; }
      }
      if (middle <= j) hi = j;
      else if (middle >= i) lo = i;
      else break;
    }
    split(from, middle - 1, next);
    split(middle + 1, to, next);
  };
  split(0, tree.length - 1, 0);

  let looks = LOOKS;
  return (lng, lat) => {
    const goal = onSphere(lng, lat);
    const most = Math.max(looks, LEAST_LOOKS);
    let left = most;
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    const search = (from: number, to: number, axis: number) => {
      if (from > to || !left) return;
      left--;
      const middle = (from + to) >> 1;
      const i = tree[middle]!;
      const d = (at[i * 3]! - goal[0]) ** 2 + (at[i * 3 + 1]! - goal[1]) ** 2 + (at[i * 3 + 2]! - goal[2]) ** 2;
      if (d < bestD || (d === bestD && i < best)) { bestD = d; best = i; }
      const next = (axis + 1) % 3;
      const off = goal[axis]! - value(middle, axis);
      const before = () => search(from, middle - 1, next);
      const after = () => search(middle + 1, to, next);
      if (off <= 0) before(); else after(); // the goal's side first
      if (off ** 2 > bestD) return; // nothing nearer on the other one
      if (off <= 0) after(); else before();
    };
    search(0, tree.length - 1, 0);
    looks -= most - left;
    return best;
  };
}
