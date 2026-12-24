import type { RouteData } from '../types.js';
import { climbFinder, DEFAULT_CLIMB_RULE, type Climb, type ClimbRule } from './climb.js';

/** M: a rise or fall counts once it exceeds this (smooths the noise of measured heights). */
export const DEFAULT_CLIMB_HYSTERESIS = 2;

/** Measurements of the steepest gradient in a stretch at most (1000 km at the default step): it is measured at every frame of a drag. */
const MAX_STEEP_STEPS = 20_000;

export interface StretchFigures {
  /** Km. */
  len: number;
  /** Climbing and descent in metres, scaled so the stretches of a route add up to its published `ascent`. */
  up: number;
  down: number;
  /** The longest climb in it, or null. */
  climb: Climb | null;
  /** The steepest gradient over `steepWindow` km (%), and where (km); null on a stretch shorter than the window. */
  max: number | null;
  maxFrom: number | null;
  maxTo: number | null;
}

export interface StretchMeterOptions {
  climb?: ClimbRule;
  /** Km over which the steepest gradient is measured. */
  steepWindow?: number;
  /** Km between two measurements of it (default 0.05; more on a stretch that would take over 20,000 of them). */
  steepStep?: number;
}

/**
 * Measures stretches of a route: `meter(a, b)` gives the figures of the stretch from km a to km b. Climbing is counted as
 * the published total was (`climbHysteresis`) and scaled to `ascent`, so the parts add up to the whole. Null when the
 * line has fewer than two known heights.
 */
export function stretchMeter(
  data: Pick<RouteData, 'line'> & Partial<Pick<RouteData, 'ascent' | 'climbHysteresis'>>,
  options: StretchMeterOptions = {},
): ((a: number, b: number) => StretchFigures) | null {
  const rule = options.climb ?? DEFAULT_CLIMB_RULE;
  const win = options.steepWindow ?? 0.2;
  const steepStep = options.steepStep ?? 0.05;
  const pts = data.line.filter((p): p is [number, number, number, number] => p[2] != null);
  if (pts.length < 2) return null;
  const kms = Float64Array.from(pts, (p) => p[3]);
  const eles = Float64Array.from(pts, (p) => p[2]);
  const last = pts.length - 1;
  const hyst = data.climbHysteresis ?? DEFAULT_CLIMB_HYSTERESIS;
  const up = new Float64Array(pts.length);
  const down = new Float64Array(pts.length);
  let anchor = eles[0]!;
  let u = 0;
  let d = 0;
  for (let i = 0; i <= last; i++) {
    const e = eles[i]!;
    if (e - anchor >= hyst) { u += e - anchor; anchor = e; }
    else if (anchor - e >= hyst) { d += anchor - e; anchor = e; }
    up[i] = u;
    down[i] = d;
  }
  const ascent = data.ascent ?? 0;
  const scale = ascent > 0 && u > 0 ? ascent / u : 1;
  /** The last row at or before km k, 0 before the first. */
  const rowAt = (k: number): number => {
    let lo = 0;
    let hi = last;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (kms[mid]! <= k) lo = mid; else hi = mid - 1; }
    return lo;
  };
  /** The height at km k, whose row is i. */
  const ele = (k: number, i: number): number => {
    const next = Math.min(i + 1, last);
    const span = kms[next]! - kms[i]!;
    return eles[i]! + (eles[next]! - eles[i]!) * (span > 0 ? Math.max(0, Math.min(1, (k - kms[i]!) / span)) : 0);
  };
  let finder: ReturnType<typeof climbFinder> | null = null;

  return (a, b) => {
    const ia = rowAt(a);
    const ib = rowAt(b);
    let max: number | null = null;
    let maxFrom: number | null = null;
    const step = Math.max(steepStep, (b - a) / MAX_STEEP_STEPS);
    // the rows of the window's two ends go along with it
    for (let k = a, i = ia, j = ia; k + win <= b + 1e-9; k += step) {
      while (i < last && kms[i + 1]! <= k) i++;
      while (j < last && kms[j + 1]! <= k + win) j++;
      const g = ((ele(k + win, j) - ele(k, i)) / (win * 1000)) * 100;
      if (max === null || g > max) { max = g; maxFrom = k; }
    }
    // the climb's rows: the stretch's own between its two ends
    finder ??= climbFinder(pts.length + 2);
    let from = ia;
    while (from <= last && kms[from]! <= a) from++;
    let to = ib;
    while (to >= from && kms[to]! >= b) to--;
    const inner = Math.max(0, to - from + 1);
    finder.km[0] = a;
    finder.ele[0] = ele(a, ia);
    if (inner) {
      finder.km.set(kms.subarray(from, to + 1), 1);
      finder.ele.set(eles.subarray(from, to + 1), 1);
    }
    finder.km[inner + 1] = b;
    finder.ele[inner + 1] = ele(b, ib);
    return {
      len: b - a,
      up: Math.round((up[ib]! - up[ia]!) * scale),
      down: Math.round((down[ib]! - down[ia]!) * scale),
      climb: finder.find(inner + 2, rule),
      max,
      maxFrom,
      maxTo: maxFrom === null ? null : maxFrom + win,
    };
  };
}
