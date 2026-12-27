import type { RouteData } from '../types.js';
import { pointAt, pxPerKm } from './line.js';

/**
 * Where the arrows of the riding direction go. The whole route in view has `count` of them, one in each equal piece of
 * the route; each zoom level (one zoom step closer than the whole route) halves the pieces, so their number on the screen
 * stays about the same and some arrow is in sight at any zoom.
 *
 * Where in its piece is decided by the caller's `clear(km, placed, tier)`, which knows the map as drawn: tier 0 = clear of
 * everything, higher tiers = more may yield (the map's names, km labels, markers that allow it). Of the clear places a
 * piece takes the one it had (so arrows stay put while the map zooms: the parent piece's arrow keeps its place in the
 * half it falls in), else the best by cost: near the middle of the piece, on a straight bit of the road. A piece with no
 * clear place in any tier gets no arrow.
 */
export interface ArrowPlacesOptions {
  /** The tiers tried, in order. */
  tiers?: readonly number[];
  /** Cost weights: off the middle of the piece, a bend of the road. */
  cost?: { offMiddle: number; bend: number };
  /** Zoom levels below the whole route's that get their own pieces. */
  maxLevel?: number;
  /** Places tried in a piece. */
  steps?: number;
}

export const ARROW_TIERS = Object.freeze([0, 1, 2, 3]);
const DEFAULT_COST = Object.freeze({ offMiddle: 0.4, bend: 4 });

export type ArrowClear = (km: number, placed: readonly number[], tier: number) => boolean;
export type InView = (lngLat: [number, number]) => boolean;

export interface ArrowPlaces {
  /** Km of the arrows of a level on the pieces `inView` sees. */
  at(level: number, inView: InView, clear: ArrowClear): number[];
  /** Degrees from north: the line's direction as the eye sees it at this level, not one bend. */
  bearing(level: number, km: number): number;
  readonly maxLevel: number;
}

const KM_PER_DEGREE = 111.32;
/** Places tried in one placing before a piece is given only a glance: a map of any route needs a few thousand at most. */
const MANY_TRIES = 10_000;

export function arrowPlaces(data: Pick<RouteData, 'line' | 'length' | 'bbox'>, count: number, options: ArrowPlacesOptions = {}): ArrowPlaces {
  const tiers = options.tiers ?? ARROW_TIERS;
  const cost = options.cost ?? DEFAULT_COST;
  const steps = options.steps ?? 40;
  const { length, line } = data;
  const [, south, , north] = data.bbox;
  const cos = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const gap = (level: number) => length / (count * 2 ** level);
  const half = (level: number) => length / 200 / 2 ** level; // the bit of road an arrow shows, to each side
  const chosen = new Map<string, number>(); // 'level/piece' → km, from the last placing

  // how straight the road is around km k: 1 = a straight line over the arrow's bit of road
  const straight = (level: number, k: number) => {
    const h = half(level);
    const a = pointAt(line, k - h);
    const b = pointAt(line, k + h);
    const km = Math.hypot((b[0] - a[0]) * cos, b[1] - a[1]) * KM_PER_DEGREE;
    return Math.min(1, km / (2 * h));
  };

  return {
    maxLevel: options.maxLevel ?? 9,
    at(level, inView, clear) {
      const placed: number[] = [];
      const pieces = count * 2 ** level;
      const h = half(level);
      let tried = 0;
      const free = (km: number, tier: number) => { tried++; return clear(km, placed, tier); };
      for (let i = 0; i < pieces; i++) {
        const from = i * gap(level);
        const to = from + gap(level);
        let seen = false;
        for (let q = 0; q < 4 && !seen; q++) seen = inView(pointAt(line, from + (q / 4) * gap(level)));
        if (!seen) continue;

        const inside = (k: number | undefined): k is number => k != null && k >= from && k < to && k >= h && k <= length - h;
        const tries = [chosen.get(`${level}/${i}`), chosen.get(`${level - 1}/${i >> 1}`)].filter(inside);
        // a thousand laps in one place are thousands of pieces, nearly all under the arrows of others: once many places have
        // been tried, a piece whose old places and middle are taken, whatever may yield, gets no arrow
        if (tried > MANY_TRIES && ![...tries, from + gap(level) / 2].some((km) => free(km, tiers[tiers.length - 1]!))) {
          chosen.delete(`${level}/${i}`);
          continue;
        }
        const rate = (): number[] => {
          const rated: [number, number][] = [];
          for (let s = 1; s < steps; s++) {
            const k = from + (s / steps) * gap(level);
            if (inside(k)) rated.push([cost.offMiddle * Math.abs((2 * s) / steps - 1) + cost.bend * (1 - straight(level, k)), k]);
          }
          return rated.sort((a, b) => a[0] - b[0]).map(([, km]) => km);
        };
        let ranked: number[] | null = null; // only once the old places are taken: most arrows stay where they are
        let k: number | undefined;
        for (const tier of tiers) {
          const fits = (km: number) => free(km, tier);
          k = tries.find(fits) ?? (ranked ??= rate()).find(fits);
          if (k !== undefined) break;
        }
        if (k === undefined) { chosen.delete(`${level}/${i}`); continue; }
        chosen.set(`${level}/${i}`, k);
        placed.push(k);
      }
      return placed;
    },
    bearing(level, k) {
      const a = pointAt(line, Math.max(0, k - half(level)));
      const b = pointAt(line, Math.min(length, k + half(level)));
      const x = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180);
      return ((Math.atan2(x, b[1] - a[1]) * 180) / Math.PI + 360) % 360;
    },
  };
}

export interface ArrowSpacing {
  /** Px of the route line on the screen per arrow, with the whole route in view. */
  spacing: number;
  /** Arrows at least. */
  min: number;
}

export const DEFAULT_ARROW_SPACING: Readonly<ArrowSpacing> = Object.freeze({ spacing: 350, min: 3 });

/**
 * How many arrows the whole route in view gets on a map whose zoom `fullZoom` shows it whole: one per `spacing` px of
 * the line, at least `min` — so the map's size decides (few on a pocket map, more on a large one), not the distance.
 */
export function arrowCount(data: Pick<RouteData, 'length' | 'bbox'>, fullZoom: number, arrows: ArrowSpacing = DEFAULT_ARROW_SPACING): number {
  const lat = (data.bbox[1] + data.bbox[3]) / 2;
  return Math.max(arrows.min, Math.round((data.length * pxPerKm(fullZoom, lat)) / arrows.spacing));
}
