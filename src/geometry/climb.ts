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

/** The longest climb by `rule` on the rows, or null without one. */
export function longestClimb(rows: readonly HeightRow[], rule: ClimbRule = DEFAULT_CLIMB_RULE): Climb | null {
  let best: Climb | null = null;
  for (let i = 0; i < rows.length; i++) {
    const [, , low, from] = rows[i]!;
    let top = low;
    for (let j = i + 1; j < rows.length; j++) {
      const [, , ele, to] = rows[j]!;
      if (ele < low || top - ele > rule.maxDrop) break;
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
