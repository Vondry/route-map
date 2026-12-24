import { simplify } from './geometry/frame.js';
import type { RouteData } from './types.js';

/** A line of more points is drawn thinned: MapLibre's worker cuts it into tiles anew for each stretch that is dragged. */
const MANY_POINTS = 5000;
/** Degrees: half a metre, less than a GPS receiver is off. */
const TOLERANCE = 5e-6;
/** Points thinned together: in pieces the time grows with the line's length, whatever its shape. */
const PIECE = 256;

/** The route as the map draws it: a long recording without the points nobody can see. Measuring takes the route itself. */
export function forDrawing(data: RouteData): RouteData {
  const { line } = data;
  if (line.length <= MANY_POINTS) return data;
  const kept: RouteData['line'] = [];
  for (let from = 0; from < line.length - 1; from += PIECE) {
    const piece = line.slice(from, from + PIECE + 1);
    const keep = simplify(piece.map(([lng, lat]) => [lng, lat]), TOLERANCE);
    for (const i of keep.slice(0, -1)) kept.push(piece[i]!); // its last point is the next piece's first
  }
  kept.push(line[line.length - 1]!);
  return { ...data, line: kept };
}
