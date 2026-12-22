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

/**
 * The longest climb by `rule` on the rows (sorted by km), or null without one.
 *
 * Every row is tried as a climb's start, but only a start that can still win is walked up: a row further away than the
 * best climb is long, before the drop that ends the climb, must lie on or over the line rising from the start at
 * `minGrade`. Both windows only move forward, so a long recording is measured in about one pass (it is measured at
 * every frame of a drag), where walking up from every row takes seconds on a long steady hill.
 */
export function longestClimb(rows: readonly HeightRow[], rule: ClimbRule = DEFAULT_CLIMB_RULE): Climb | null {
  const n = rows.length;
  /** Metres over a line rising at `minGrade` from km 0: a piece averages at least that when its end is not lower here. */
  const over = (i: number) => rows[i]![2] - rule.minGrade * 10 * rows[i]![3];
  // two queues of row indexes, the highest first: the heights in i…stop, `over` in next…stop
  const tops: number[] = [];
  const ends: number[] = [];
  let top0 = 0;
  let end0 = 0;
  let stop = 0; // the first row that drops too far below the top since row i
  let next = 0; // the first row further from row i than the best climb is long
  let best: Climb | null = null;
  for (let i = 0; i < n; i++) {
    const [, , low, from] = rows[i]!;
    while (top0 < tops.length && tops[top0]! < i) top0++;
    for (; stop < n; stop++) {
      const ele = rows[stop]![2];
      if (top0 < tops.length && rows[tops[top0]!]![2] - ele > rule.maxDrop) break;
      while (tops.length > top0 && rows[tops[tops.length - 1]!]![2] <= ele) tops.pop();
      tops.push(stop);
      while (ends.length > end0 && over(ends[ends.length - 1]!) <= over(stop)) ends.pop();
      ends.push(stop);
    }
    while (next < n && rows[next]![3] - from <= (best?.len ?? 0)) next++;
    if (next === n) break; // nothing longer is left
    while (end0 < ends.length && ends[end0]! < next) end0++;
    // (a hair of tolerance: the exact test is `avg` below)
    if (end0 === ends.length || over(ends[end0]!) < over(i) - 1e-6) continue;

    let top = low;
    for (let j = i + 1; j < stop; j++) {
      const [, , ele, to] = rows[j]!;
      if (ele < low) break;
      if (ele < top) continue; // a climb ends at its top
      top = ele;
      const len = to - from;
      const gain = ele - low;
      if (len <= (best?.len ?? 0) || gain < rule.minGain) continue;
      const avg = gain / (len * 10); // m per km → %
      if (avg >= rule.minGrade) best = { from, to, len, gain, avg };
    }
  }
  return best;
}
