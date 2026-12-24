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

/**
 * Finds the longest climb on up to `size` rows: put them into `km` and `ele` (sorted by km), then ask `find(n, rule)`. The
 * arrays serve every call: a stretch is measured at every frame of a drag.
 *
 * The rows are taken as a climb's start from the last to the first, with the tops a climb from there may end at (each
 * row as high as all before it) kept in a stack, the furthest first. The climb ends at the furthest top that is on or
 * over the line rising from the start at `minGrade`, before the first row under the start or too far under a top. Each
 * is found by halving: n log n steps whatever the heights are, where walking up from the rows takes seconds on a long or
 * noisy recording.
 */
export function climbFinder(size: number) {
  const km = new Float64Array(size);
  const ele = new Float64Array(size);
  /** Metres over a line rising at `minGrade` from km 0: a piece averages at least that when its end is not lower here. */
  const over = new Float64Array(size);
  const tops = new Int32Array(size); // the furthest first, each at least as high as the next
  const lows = new Int32Array(size); // the rows lower than all before them, the furthest and lowest first
  let most = 1;
  while (most < size) most *= 2;
  /** The highest `over` of the tops: the leaves are the tops, the children of node k are 2k and 2k + 1. */
  const tree = new Float64Array(2 * most);

  const find = (n: number, rule: ClimbRule): Climb | null => {
    if (!n) return null;
    const { maxDrop, minGain } = rule;
    const grade = rule.minGrade * 10;
    for (let i = 0; i < n; i++) over[i] = ele[i]! - grade * km[i]!;
    let leaves = 1;
    while (leaves < n) leaves *= 2;
    tree.fill(Number.NEGATIVE_INFINITY, 0, 2 * leaves);
    let topCount = 0;
    let lowCount = 0;
    let dropped = n; // the first row more than maxDrop under a top since row i
    let start = -1;
    let longest = 0;
    for (let i = n - 1; i >= 0; i--) {
      const low = ele[i]!;
      while (lowCount && ele[lows[lowCount - 1]!]! >= low) lowCount--;
      while (topCount && ele[tops[topCount - 1]!]! < low) topCount--;
      // the lows too far under this row come first
      let lo = 0;
      let hi = lowCount;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (low - ele[lows[mid]!]! > maxDrop) lo = mid + 1; else hi = mid; }
      if (lo) dropped = Math.min(dropped, lows[lo - 1]!);
      const end = Math.min(dropped, lowCount ? lows[lowCount - 1]! : n);
      // so do the tops past the end
      lo = 0;
      hi = topCount;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (tops[mid]! >= end) lo = mid + 1; else hi = mid; }
      if (lo < topCount) {
        const least = over[i]! - HAIR;
        let k = lo + leaves; // the first top from here on that is steep enough
        while (k && tree[k]! < least) {
          while (k & 1) k >>= 1; // the last of its parent's: on past the parent
          if (k) k++;
        }
        if (k) {
          while (k < leaves) { k *= 2; if (tree[k]! < least) k++; }
          const place = k - leaves;
          if (place < topCount && ele[tops[place]!]! - low >= minGain) {
            const len = km[tops[place]!]! - km[i]!;
            if (len > 0 && len >= longest) { start = i; longest = len; } // of climbs as long as each other the first
          }
        }
      }
      lows[lowCount++] = i;
      let k = topCount + leaves;
      let highest = over[i]!;
      tree[k] = highest;
      while ((k >>= 1)) {
        highest = Math.max(tree[2 * k]!, tree[2 * k + 1]!);
        if (tree[k] === highest) break; // nothing changes from here up
        tree[k] = highest;
      }
      tops[topCount++] = i;
    }
    if (start < 0) return null;

    // of several rows at the km where it ends, the first that makes a climb
    const low = ele[start]!;
    const from = km[start]!;
    let end = start;
    for (let j = start + 1, top = low; j < n; j++) {
      if (ele[j]! < top) continue;
      top = ele[j]!;
      if (km[j]! - from === longest && top - low >= minGain && over[j]! >= over[start]! - HAIR) { end = j; break; }
    }
    const gain = ele[end]! - low;
    return { from, to: km[end]!, len: longest, gain, avg: gain / (longest * 10) }; // m per km → %
  };
  return { km, ele, find };
}

/** The longest climb by `rule` on the rows (sorted by km), or null without one. */
export function longestClimb(rows: readonly HeightRow[], rule: ClimbRule = DEFAULT_CLIMB_RULE): Climb | null {
  const finder = climbFinder(rows.length);
  rows.forEach((row, i) => { finder.km[i] = row[3]; finder.ele[i] = row[2]; });
  return finder.find(rows.length, rule);
}
