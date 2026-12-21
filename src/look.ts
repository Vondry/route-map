import type { RouteLook } from './types.js';

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** The route's look when nothing is given: a white casing under the route's colour, gold-and-black caution stripes. */
export const DEFAULT_ROUTE_LOOK: Readonly<RouteLook> = Object.freeze({
  casing: { color: '#ffffff', width: 9, opacity: 0.95 },
  lineWidth: 5,
  arrows: { spacing: 350, min: 3 },
  caution: { color: '#ffce00', base: '#1b1f1a', width: 9, dash: [0.9, 0.9] },
  selection: { casingWidth: 13, lineWidth: 8, dimOpacity: 0.35, climbColor: '#1b1f1a' },
  places: {
    font: 'Noto Sans Regular',
    townFont: 'Noto Sans Bold',
    size: 11,
    townSize: 12.5,
    color: '#1b1f1a',
    halo: '#ffffff',
    haloWidth: 1.5,
    padding: 6,
  },
  padding: 40,
});

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function merge<T>(base: T, over: unknown): T {
  if (!isObject(base) || !isObject(over)) return (over === undefined ? base : over) as T;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    // a look parsed from JSON may carry `__proto__`: never a key of the look
    if (value === undefined || key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = merge((base as Record<string, unknown>)[key], value);
  }
  return out as T;
}

/** The default look with the given parts replaced, at any depth: `routeLook({ casing: { width: 11 } })`. */
export const routeLook = (look?: DeepPartial<RouteLook> | RouteLook): RouteLook => merge(DEFAULT_ROUTE_LOOK as RouteLook, look);
