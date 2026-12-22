import type { BBox, LinePoint, ProfilePoint, RouteData, RouteNote, RoutePlace } from './types.js';
import { DEFAULT_CLIMB_HYSTERESIS } from './geometry/meter.js';
import { indexAt } from './geometry/line.js';

/**
 * RouteData from what a project has: a GPX file or a GeoJSON line. km along the line, the bounding box, the elevation
 * profile and the total climbing (counted with `climbHysteresis`) are computed here, in the browser or in Node.
 */
export interface InputOptions {
  color?: string;
  notes?: RouteNote[];
  places?: RoutePlace[];
  /** M (default 2). */
  climbHysteresis?: number;
  /** Points of the elevation profile at most (thinned evenly by distance). */
  profilePoints?: number;
  /**
   * A track of several segments (GPX <trkseg>, a MultiLineString): `join` (default) rides them in order, the jump from
   * one segment's end to the next one's start counted as a straight line, as GPX tools do — right for a track broken
   * by a lost GPS signal; `longest` keeps the longest segment alone.
   */
  segments?: 'join' | 'longest';
}

type Coordinate = [number, number, number?] | number[];
type LineLike =
  | { type: 'LineString'; coordinates: Coordinate[] }
  | { type: 'MultiLineString'; coordinates: Coordinate[][] }
  | { type: 'Feature'; geometry: LineLike; properties?: unknown }
  | { type: 'FeatureCollection'; features: { type: 'Feature'; geometry: LineLike | { type: string } }[] };

const EARTH_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a: readonly (number | null | undefined)[], b: readonly (number | null | undefined)[]): number {
  const dLat = rad(b[1]! - a[1]!);
  const dLng = rad(b[0]! - a[0]!);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1]!)) * Math.cos(rad(b[1]!)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The line's segments: one for a LineString, each part of a MultiLineString. */
function segmentsOf(input: LineLike): Coordinate[][] {
  switch (input.type) {
    case 'LineString': return [input.coordinates];
    case 'MultiLineString': return input.coordinates;
    case 'Feature': return segmentsOf(input.geometry);
    case 'FeatureCollection': {
      const line = input.features.find((f) => f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString');
      if (!line) throw new Error('route-map: the FeatureCollection has no LineString');
      return segmentsOf(line.geometry as LineLike);
    }
  }
}

const finite = (c: Coordinate) => Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[1]!) <= 90 && Math.abs(c[0]!) <= 180;
const lengthOf = (points: Coordinate[]) => points.reduce((km, c, i) => (i ? km + distanceKm(points[i - 1]!, c) : 0), 0);

/** The segments as one list of points (`join`) or the longest alone; points without a valid position left out. */
function chooseSegments(segments: Coordinate[][], mode: InputOptions['segments']): Coordinate[] {
  const valid = segments.map((points) => points.filter(finite)).filter((points) => points.length);
  if (mode === 'longest') return valid.reduce<Coordinate[]>((best, points) => (lengthOf(points) > lengthOf(best) ? points : best), []);
  return valid.flat();
}

/** Km of a note from the line's point nearest to it, when it has a position but no km. */
function placeNote(note: RouteNote, line: LinePoint[]): RouteNote {
  if (note.km != null || note.lat == null || note.lng == null) return note;
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (const p of line) {
    const d = distanceKm(p, [note.lng, note.lat]);
    if (d < bestD) { bestD = d; best = p[3]; }
  }
  return { ...note, km: Math.round(best * 10) / 10 };
}

export function fromCoordinates(coordinates: Coordinate[], options: InputOptions = {}): RouteData {
  const points = coordinates.filter(finite);
  if (points.length < 2) throw new Error('route-map: a route needs at least two points');
  let km = 0;
  const line: LinePoint[] = points.map((c, i) => {
    if (i) km += distanceKm(points[i - 1]!, c);
    const ele = c[2];
    return [c[0]!, c[1]!, typeof ele === 'number' && Number.isFinite(ele) ? ele : null, km];
  });
  const bbox: BBox = line.reduce<BBox>((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])],
    [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY]);

  const hysteresis = options.climbHysteresis ?? DEFAULT_CLIMB_HYSTERESIS;
  const heights = line.filter((p) => p[2] != null) as [number, number, number, number][];
  let ascent = 0;
  let anchor = heights[0]?.[2] ?? 0;
  for (const p of heights) {
    if (p[2] - anchor >= hysteresis) { ascent += p[2] - anchor; anchor = p[2]; }
    else if (anchor - p[2] >= hysteresis) anchor = p[2];
  }

  // the profile: the heights at evenly spaced km, at most `profilePoints`
  const profile: ProfilePoint[] = [];
  if (heights.length >= 2) {
    const n = Math.min(options.profilePoints ?? 400, heights.length);
    for (let i = 0; i < n; i++) {
      const k = (km * i) / (n - 1);
      const j = indexAt(heights, k, 3);
      const a = heights[j]!;
      const b = heights[j + 1] ?? a;
      const span = b[3] - a[3];
      profile.push([k, a[2] + (b[2] - a[2]) * (span > 0 ? Math.max(0, Math.min(1, (k - a[3]) / span)) : 0)]);
    }
  }

  return {
    line,
    profile,
    length: km,
    bbox,
    ascent: Math.round(ascent),
    climbHysteresis: hysteresis,
    notes: (options.notes ?? []).map((n) => placeNote(n, line)),
    places: options.places ?? [],
    color: options.color ?? '#1f5fa8',
  };
}

/** From a GeoJSON LineString / MultiLineString, a Feature of one, or the first one in a FeatureCollection. */
export function fromGeoJSON(input: LineLike, options: InputOptions = {}): RouteData {
  return fromCoordinates(chooseSegments(segmentsOf(input), options.segments), options);
}

/**
 * From a GPX file's text: its track (else its route) points with their heights; its waypoints become notes (type
 * `info`, or the waypoint's <type> when it is one of yours), placed at the km of the nearest point of the line.
 */
/** An attribute as degrees: a missing or empty one is NaN (Number('') would be 0, a point off the coast of Africa). */
const degrees = (value: string | null) => (value == null || value.trim() === '' ? Number.NaN : Number(value));

export interface GpxOptions extends InputOptions {
  /**
   * A DOMParser where there is none (Node: from linkedom, xmldom, …). A GPX file from a visitor is untrusted XML: pick a
   * parser that does not resolve external entities (a browser's never does, nor do linkedom and @xmldom/xmldom).
   */
  parser?: DOMParser;
  /** A waypoint's note type: by default its <type>, else `info`. */
  waypointType?: (waypoint: { name: string; type: string; sym: string; desc: string }) => string;
}

export function fromGpx(text: string, options: GpxOptions = {}): RouteData {
  const doc = (options.parser ?? new DOMParser()).parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('route-map: not a valid GPX file');
  const point = (el: Element): Coordinate => {
    const ele = el.getElementsByTagName('ele')[0]?.textContent;
    return [degrees(el.getAttribute('lon')), degrees(el.getAttribute('lat')), ele != null && ele.trim() !== '' ? Number(ele) : Number.NaN];
  };
  // a track's segments, else the route's points as one segment
  const tracks = [...doc.getElementsByTagName('trkseg')].map((seg) => [...seg.getElementsByTagName('trkpt')].map(point));
  const route = [...doc.getElementsByTagName('rtept')].map(point);
  const segments = tracks.some((t) => t.length) ? tracks : [route];
  const coordinates = chooseSegments(segments, options.segments);
  const waypoints: RouteNote[] = [...doc.getElementsByTagName('wpt')].map((el) => {
    const read = (tag: string) => el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
    const waypoint = { name: read('name'), type: read('type'), sym: read('sym'), desc: read('desc') };
    return {
      type: options.waypointType?.(waypoint) || waypoint.type || 'info',
      title: waypoint.name || null,
      text: waypoint.desc || null,
      lat: degrees(el.getAttribute('lat')),
      lng: degrees(el.getAttribute('lon')),
    };
  }).filter((note) => Number.isFinite(note.lat) && Number.isFinite(note.lng)); // a waypoint without a valid position
  return fromCoordinates(coordinates, { ...options, notes: [...waypoints, ...(options.notes ?? [])] });
}
