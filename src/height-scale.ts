import type { ProfilePoint } from './types.js';

/** Px over the heights, and under them for the km labels. */
export const PROFILE_TOP = 6;
export const PROFILE_BOTTOM = 18;

/** The heights of a profile and where they are drawn: the same in the page (createElevationProfile) and from a server (profileSvg). */
export function heightScale(profile: readonly ProfilePoint[]) {
  // a loop, not Math.min(...): a long profile would pass the engines' limit of arguments
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const [, ele] of profile) { if (ele < min) min = ele; if (ele > max) max = ele; }
  return {
    min,
    max,
    /** Px from the top for a height, in a picture `height` px high. */
    y: (ele: number, height: number) => PROFILE_TOP + (1 - (ele - min + 5) / (max - min + 10)) * (height - PROFILE_BOTTOM - PROFILE_TOP),
  };
}
