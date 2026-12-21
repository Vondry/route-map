import type { MapLibre } from './types.js';

export interface MapLibreAssets {
  /** URL of MapLibre's ES module build (maplibre-gl.mjs, or a copy of it). */
  module: string;
  /** URL of maplibre-gl.css; added to <head> once unless a stylesheet with the same path is there already. */
  css?: string;
  /** URL of the worker, when the files are renamed or moved (MapLibre's own lookup would not find it). */
  worker?: string;
}

const loading = new Map<string, Promise<MapLibre>>();

function loadStylesheet(href: string): Promise<void> {
  const path = new URL(href, location.href).pathname;
  const present = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
    .some((link) => link.href === href || new URL(link.href, location.href).pathname === path);
  if (present) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`route-map: the stylesheet ${href} did not load`));
    document.head.append(link);
  });
}

/**
 * Loads MapLibre once per page, however many maps ask for it, and soft navigations keep it. Not needed when the host
 * imports MapLibre itself: pass its namespace as `lib` instead.
 */
export function loadMapLibre(assets: MapLibreAssets): Promise<MapLibre> {
  const key = new URL(assets.module, location.href).href;
  let promise = loading.get(key);
  if (!promise) {
    promise = Promise.all([
      import(/* @vite-ignore */ key) as Promise<MapLibre & { default?: MapLibre }>,
      assets.css ? loadStylesheet(assets.css) : undefined,
    ]).then(([module]) => {
      const lib = (module.Map ? module : module.default ?? module) as MapLibre;
      if (assets.worker) lib.setWorkerUrl(new URL(assets.worker, location.href).href);
      return lib;
    });
    promise.catch(() => loading.delete(key)); // a failed load may be tried again
    loading.set(key, promise);
  }
  return promise;
}
