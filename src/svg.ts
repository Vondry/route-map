import { cssColor } from './color.js';
import { fitFrame, simplify } from './geometry/frame.js';
import { heightScale, PROFILE_BOTTOM } from './height-scale.js';
import { routeLook, type DeepPartial } from './look.js';
import type { RouteData, RouteLook } from './types.js';

/**
 * The route and its profile as SVG markup, made without a DOM: for a server to put into the page (or a mail, a list of
 * routes), where the map takes their place once it is drawn. Plain strings; everything from the route's data is a number
 * or escaped, and there is no style attribute and no script, so a strict Content-Security-Policy is fine with them.
 */
export interface SvgOptions {
  /** What the picture shows, for screen readers; without it they skip the picture. */
  label?: string;
}

export interface RouteSvgOptions extends SvgOptions {
  /** The look given to the map: the line and its casing are drawn as wide as there. */
  look?: DeepPartial<RouteLook>;
}

export interface ProfileSvgOptions extends SvgOptions {
  /** Px (default 110, the height of the profile mountRouteMap makes). */
  height?: number;
}

type Point = [x: number, y: number];

/** Units of a picture's width (of a route's: its longer side). */
const SIZE = 1000;
/** Units a drawn line may be off, well under a pixel or about one. */
const TOLERANCE = 0.5;
/** Points handed to `simplify` at most: its time grows with their square on a hostile line. */
const MAX_POINTS = 5000;

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** An element; an attribute without a value is left out. */
const tag = (name: string, attrs: Record<string, string | number | undefined>, ...children: string[]) =>
  `<${name}${Object.entries(attrs).map(([key, value]) => (value === undefined ? '' : ` ${key}="${escape(String(value))}"`)).join('')}>${children.join('')}</${name}>`;
const round = (value: number) => Math.round(value * 10) / 10;

/** The line's points that make a difference in the picture, as the `points` of a polyline. */
function outline(points: Point[]): string {
  const last = points.length - 1;
  let from = points[0];
  let kept = points.filter((p, i) => {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return false;
    if (i && i < last && Math.hypot(p[0] - from![0], p[1] - from![1]) < TOLERANCE / 2) return false;
    from = p;
    return true;
  });
  const every = Math.ceil(kept.length / MAX_POINTS);
  if (every > 1) kept = kept.filter((_, i) => i % every === 0 || i === kept.length - 1);
  return simplify(kept, TOLERANCE).map((i) => kept[i]!.map(round).join()).join(' ');
}

const picture = (part: string, { label }: SvgOptions, attrs: Record<string, string | number>, ...children: string[]) =>
  tag('svg', {
    xmlns: 'http://www.w3.org/2000/svg', 'data-rm': '', 'data-part': part, ...attrs, width: '100%', overflow: 'visible',
    role: label ? 'img' : undefined, 'aria-label': label || undefined, 'aria-hidden': label ? undefined : 'true',
  }, ...children);

/** As wide on the screen as given, whatever size the picture is shown at. */
const stroke = (color: string, width: number, opacity?: number) => ({
  fill: 'none', stroke: color, 'stroke-width': width, 'stroke-opacity': opacity,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
});

/** Web Mercator has no poles: a map ends there too. */
const onMap = (lat: number) => Math.max(-85, Math.min(85, lat));

/**
 * The route's line on its casing, framed as the map frames it. It fills its box: in one of the map's size with
 * `look.padding` (40 px) of padding it lies exactly where the map will draw the line.
 */
export function routeSvg(data: Pick<RouteData, 'line' | 'bbox' | 'color'>, options: RouteSvgOptions = {}): string {
  const { casing, lineWidth } = routeLook(options.look);
  const [west, south, east, north] = data.bbox;
  const frame = fitFrame([west, onMap(south), east, onMap(north)], SIZE);
  const points = outline(data.line.map((p) => frame.project(p[0], onMap(p[1]))));
  return picture('route-svg', options, { viewBox: `0 0 ${round(frame.width)} ${round(frame.height)}`, height: '100%' },
    tag('polyline', { points, ...stroke(casing.color, casing.width, casing.opacity) }),
    tag('polyline', { points, ...stroke(cssColor(data.color), lineWidth) }));
}

/**
 * The elevation profile's area and line, where createElevationProfile draws them at the same height and any width
 * (without its km labels and marks). An empty string for a route without heights.
 */
export function profileSvg(data: Pick<RouteData, 'profile' | 'length' | 'color'>, options: ProfileSvgOptions = {}): string {
  const { profile, length } = data;
  if (!profile || profile.length < 2 || !(length > 0) || !Number.isFinite(length)) return '';
  const height = options.height ?? 110;
  const color = cssColor(data.color);
  const { y } = heightScale(profile);
  const points = outline(profile.map(([km, ele]) => [(km / length) * SIZE, y(ele, height)]));
  const bottom = height - PROFILE_BOTTOM;
  return picture('profile-svg', options, { viewBox: `0 0 ${SIZE} ${height}`, preserveAspectRatio: 'none', height },
    tag('polygon', { points: `0,${bottom} ${points} ${SIZE},${bottom}`, fill: color, 'fill-opacity': 0.18 }),
    tag('polyline', { points, ...stroke(color, 2) }));
}
