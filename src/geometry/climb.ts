/**
 * What counts as a climb: the longest piece that averages at least `minGrade` %, never drops more than `maxDrop` m below
 * its highest point so far, and gains at least `minGain` m.
 *
 * The defaults were chosen by a sweep over 52 stretches of real cycling routes (each whole and between its refreshment
 * stops): lower grades pick false flats, from 4 % up long hills are cut into pieces; `maxDrop` made next to no difference
 * between 5 and 15 m, `minGain` none between 10 and 30 m.
 */
export interface ClimbRule {
  /** %. */
  minGrade: number;
  /** M. */
  maxDrop: number;
  /** M. */
  minGain: number;
}

export const DEFAULT_CLIMB_RULE: Readonly<ClimbRule> = Object.freeze({ minGrade: 3.5, maxDrop: 10, minGain: 30 });

export interface Climb {
  /** Km where it starts and ends. */
  from: number;
  to: number;
  /** Km. */
  len: number;
  /** M. */
  gain: number;
  /** Average gradient, %. */
  avg: number;
}

/** Rows of [lng, lat, ele, km] with known heights. */
export type HeightRow = readonly [number, number, number, number];

/** M: a climb exactly as steep as `minGrade` counts, whatever the rounding of its sums. */
const HAIR = 1e-6;

/** How many of the numbers 0…n - 1 pass, when those that pass come first. */
function leading(n: number, passes: (i: number) => boolean): number {
  let [lo, hi] = [0, n];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (passes(mid)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Numbers by position, and the first position from `from` on with a number of at least `least`, in O(log size). */
function maxTree(size: number) {
  let leaves = 1;
  while (leaves < size) leaves *= 2;
  const max = new Float64Array(2 * leaves).fill(Number.NEGATIVE_INFINITY); // a node's children: 2k and 2k + 1
  return {
    set(position: number, value: number) {
      let k = position + leaves;
      max[k] = value;
      while ((k >>= 1)) max[k] = Math.max(max[2 * k]!, max[2 * k + 1]!);
    },
    first(from: number, least: number): number {
      let k = from + leaves;
      while (max[k]! < least) {
        while (k & 1) k >>= 1; // the last of its parent's: on past the parent
        if (!k) return leaves;
        k++;
      }
      while (k < leaves) { k *= 2; if (max[k]! < least) k++; }
      return k - leaves;
    },
  };
}

/**
 * The longest climb by `rule` on the rows (sorted by km), or null without one.
 *
 * The rows are taken as a climb's start from the last to the first, with the tops a climb from there may end at (each
 * row as high as all before it) kept in a stack, the furthest first. The climb ends at the furthest top that is on or
 * over the line rising from the start at `minGrade`, before the first row under the start or too far under a top. Each
 * is found by halving: n log n steps whatever the heights are (it is measured at every frame of a drag), where walking
 * up from the rows takes seconds on a long or noisy recording.
 */
export function longestClimb(rows: readonly HeightRow[], rule: ClimbRule = DEFAULT_CLIMB_RULE): Climb | null {
  const n = rows.length;
  const ele = (i: number) => rows[i]![2];
  /** Metres over a line rising at `minGrade` from km 0: a piece averages at least that when its end is not lower here. */
  const over = (i: number) => ele(i) - rule.minGrade * 10 * rows[i]![3];
  const tops: number[] = []; // the furthest first, each at least as high as the next
  const lows: number[] = []; // the rows lower than all before them, the furthest and lowest first
  const steepness = maxTree(n); // `over` of the tops
  let dropped = n; // the first row more than maxDrop under a top since row i
  let start = -1;
  let longest = 0;
  for (let i = n - 1; i >= 0; i--) {
    const [, , low, from] = rows[i]!;
    while (lows.length && ele(lows[lows.length - 1]!) >= low) lows.pop();
    while (tops.length && ele(tops[tops.length - 1]!) < low) tops.pop();
    const drops = leading(lows.length, (p) => low - ele(lows[p]!) > rule.maxDrop);
    if (drops) dropped = Math.min(dropped, lows[drops - 1]!);
    const end = Math.min(dropped, lows[lows.length - 1] ?? n);
    const past = leading(tops.length, (p) => tops[p]! >= end);
    const top = past < tops.length ? tops[steepness.first(past, over(i) - HAIR)] : undefined;
    if (top !== undefined && ele(top) - low >= rule.minGain) {
      const len = rows[top]![3] - from;
      if (len > 0 && len >= longest) { start = i; longest = len; } // of climbs as long as each other the first
    }
    lows.push(i);
    steepness.set(tops.length, over(i));
    tops.push(i);
  }
  if (start < 0) return null;

  // of several rows at the km where it ends, the first that makes a climb
  const [, , low, from] = rows[start]!;
  let end = start;
  for (let j = start + 1, top = low; j < n; j++) {
    if (ele(j) < top) continue;
    top = ele(j);
    if (rows[j]![3] - from === longest && top - low >= rule.minGain && over(j) >= over(start) - HAIR) { end = j; break; }
  }
  const gain = ele(end) - low;
  return { from, to: rows[end]![3], len: longest, gain, avg: gain / (longest * 10) }; // m per km → %
}
