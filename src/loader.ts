import type { MapLibre } from './types.js';

export interface MapLibreAssets {
  /**
   * URL of MapLibre's ES module build (maplibre-gl.mjs, or a copy of it): MapLibre 6 or later. MapLibre 5 has only a UMD
   * build, which cannot be imported by URL: import it through your bundler and pass its namespace as `lib`.
   */
  module: string;
  /** URL of maplibre-gl.css; added to <head> once unless a stylesheet with the same path is there already. */
  css?: string;
  /** URL of the worker, when the files are renamed or moved (MapLibre's own lookup would not find it). */
  worker?: string;
}

/** The modules, loaded or on their way. */
const modules = new Map<string, Promise<MapLibre>>();
/** The stylesheets on their way: one that has loaded is found in <head>. */
const stylesheets = new Map<string, Promise<void>>();

/**
 * Adds the stylesheet once: a link to the same file on the same origin is there already (whatever its ?v=), or is
 * added and awaited, also by who asks meanwhile. A link that failed is taken out again, so a later try loads it anew.
 */
function loadStylesheet(href: string): Promise<void> {
  const target = new URL(href, location.href);
  const file = target.origin + target.pathname;
  const coming = stylesheets.get(file);
  if (coming) return coming;
  const present = [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
    .some((link) => {
      const url = new URL(link.href, location.href);
      return url.origin + url.pathname === file;
    });
  if (present) return Promise.resolve();
  const promise = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => { stylesheets.delete(file); resolve(); };
    link.onerror = () => {
      stylesheets.delete(file);
      link.remove();
      reject(new Error(`route-map: the stylesheet ${href} did not load`));
    };
    document.head.append(link);
  });
  stylesheets.set(file, promise);
  return promise;
}

function loadModule(url: string): Promise<MapLibre> {
  let promise = modules.get(url);
  if (!promise) {
    promise = (import(/* @vite-ignore */ url) as Promise<MapLibre & { default?: MapLibre }>).then((module) => {
      const lib = (module.Map ? module : module.default ?? module) as MapLibre;
      if (!lib || typeof lib.Map !== 'function') {
        throw new Error(`route-map: ${url} is not MapLibre GL JS as an ES module (MapLibre 6 or later; with 5, pass its namespace as \`lib\`)`);
      }
      return lib;
    });
    promise.catch(() => modules.delete(url)); // a failed load may be tried again
    modules.set(url, promise);
  }
  return promise;
}

/**
 * Loads MapLibre once per page, however many maps ask for it, and soft navigations keep it. Each call's stylesheet and
 * worker count, also when the module is there already (the worker: give it before the first map is made, MapLibre
 * keeps the workers it has started). Not needed when the host imports MapLibre itself: pass its
 * namespace as `lib` instead.
 */
export async function loadMapLibre(assets: MapLibreAssets): Promise<MapLibre> {
  const [lib] = await Promise.all([
    loadModule(new URL(assets.module, location.href).href),
    assets.css ? loadStylesheet(assets.css) : undefined,
  ]);
  if (assets.worker) {
    if (typeof lib.setWorkerUrl !== 'function') throw new Error('route-map: this MapLibre cannot take a worker URL (setWorkerUrl)');
    lib.setWorkerUrl(new URL(assets.worker, location.href).href);
  }
  return lib;
}
