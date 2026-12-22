import { h, s } from './dom.js';
import { createRouteMap, type ProfileElements, type RouteMap, type RouteMapOptions, type ShowOptions } from './route-map.js';
import type { RouteData } from './types.js';

export interface MountOptions extends RouteMapOptions {
  data: RouteData;
  /**
   * An element to put the elevation profile in (the library makes its hover line, svg, stretch line and clear button),
   * or the elements of your own.
   */
  profile?: HTMLElement | ProfileElements | null;
  placeholder?: ShowOptions['placeholder'];
  back?: ShowOptions['back'];
}

/** The parts of a profile in `box`: the hover line, the svg, the stretch's line and its clear button. */
export function profileIn(box: HTMLElement, options: Pick<RouteMapOptions, 'classes'> = {}): ProfileElements {
  const classes = options.classes;
  // no aria-live: the hover changes with every move of the pointer (the stretch line below speaks)
  const hover = h('div', 'profile-hover', classes, {}, '\u00a0');
  const svg = s('svg', null, undefined, {}) as SVGSVGElement;
  svg.style.cssText = 'display:block;width:100%;height:110px;touch-action:pan-y;user-select:none';
  const status = h('span', 'profile-status', classes, { 'aria-live': 'polite' });
  // the ✕ is a picture: the button is named by the profile (ElevationProfile.Clear)
  const clearButton = h('button', 'profile-clear', classes, { type: 'button', hidden: '' }, h('span', 'profile-clear-icon', classes, { 'aria-hidden': 'true' }, '✕'));
  box.replaceChildren(hover, svg, h('div', 'profile-footer', classes, {}, status, ' ', clearButton));
  return { svg, hover, status, clearButton };
}

/**
 * The one-call start: a route map in `container` with everything on (route, pins, arrows, km labels, place names, the
 * dot and a stretch picked on the profile), and its profile in `profile` if given.
 *
 *   const map = mountRouteMap(document.getElementById('map'), { lib: maplibregl, data, profile: document.getElementById('profile') });
 */
export function mountRouteMap(container: HTMLElement, options: MountOptions): RouteMap {
  const { data, profile, placeholder, back, ...rest } = options;
  const map = createRouteMap(container, rest);
  const elements = profile instanceof HTMLElement ? profileIn(profile, rest) : profile ?? null;
  // the caller has no promise to catch: a map that cannot be shown says why (also as the 'error' event)
  map.show(data, { profile: elements, placeholder: placeholder ?? null, back: back ?? null }).catch((error: unknown) => console.error(error));
  return map;
}
