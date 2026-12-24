import type { MapLibre } from './types.js';

/** MapLibre from what an import gives: its namespace, or its default export (a UMD build through some bundlers); null when it is neither. */
export function mapLibreIn(module: unknown): MapLibre | null {
  const given = module as (MapLibre & { default?: MapLibre }) | null | undefined;
  return [given, given?.default].find((lib) => typeof lib?.Map === 'function') ?? null;
}
