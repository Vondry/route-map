import type { RouteData } from '../types.js';
import { DEFAULT_CLIMB_RULE, longestClimb, type Climb, type ClimbRule, type HeightRow } from './climb.js';
import { indexAt } from './line.js';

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
  const hyst = data.climbHysteresis ?? DEFAULT_CLIMB_HYSTERESIS;
  const up: number[] = [];
  const down: number[] = [];
  let anchor = pts[0]![2];
  let u = 0;
  let d = 0;
  for (const p of pts) {
    if (p[2] - anchor >= hyst) { u += p[2] - anchor; anchor = p[2]; }
    else if (anchor - p[2] >= hyst) { d += anchor - p[2]; anchor = p[2]; }
    up.push(u);
    down.push(d);
  }
  const ascent = data.ascent ?? 0;
  const scale = ascent > 0 && u > 0 ? ascent / u : 1;
  const ele = (k: number): number => {
    const i = indexAt(pts, k, 3);
    const a = pts[i]!;
    const b = pts[i + 1] ?? a;
    const span = b[3] - a[3];
    return a[2] + (b[2] - a[2]) * (span > 0 ? Math.max(0, Math.min(1, (k - a[3]) / span)) : 0);
  };

  return (a, b) => {
    const ia = indexAt(pts, a, 3);
    const ib = indexAt(pts, b, 3);
    let max: number | null = null;
    let maxFrom: number | null = null;
    const step = Math.max(steepStep, (b - a) / MAX_STEEP_STEPS);
    for (let k = a; k + win <= b + 1e-9; k += step) {
      const g = ((ele(k + win) - ele(k)) / (win * 1000)) * 100;
      if (max === null || g > max) { max = g; maxFrom = k; }
    }
    const rows: HeightRow[] = [[0, 0, ele(a), a]];
    for (let i = ia; i < pts.length && pts[i]![3] < b; i++) if (pts[i]![3] > a) rows.push(pts[i]!);
    rows.push([0, 0, ele(b), b]);
    return {
      len: b - a,
      up: Math.round((up[ib]! - up[ia]!) * scale),
      down: Math.round((down[ib]! - down[ia]!) * scale),
      climb: longestClimb(rows, rule),
      max,
      maxFrom,
      maxTo: maxFrom === null ? null : maxFrom + win,
    };
  };
}
