import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, openExample } from './offline';

const src = `/@fs${resolve('src/loader.ts')}`;
const mapLibre = `/@fs${resolve('node_modules/maplibre-gl/dist/maplibre-gl.mjs')}`;
const css = `/@fs${resolve('node_modules/maplibre-gl/dist/maplibre-gl.css')}`;

// loadMapLibre imports MapLibre's ES module build by URL: MapLibre 6 and later (5 is UMD only: passed as `lib`)
const mapLibreMajor = Number(JSON.parse(readFileSync(resolve('node_modules/maplibre-gl/package.json'), 'utf8')).version.split('.')[0]);

test('loadMapLibre in a real <head>: a stylesheet that failed is tried again, one that loaded is not added twice', async ({ page }) => {
  test.skip(mapLibreMajor < 6, 'MapLibre 5 has no ES module build to load by URL');
  await openExample(page, 'blocks');
  await page.route('**/missing.css', (route) => route.abort()); // a stylesheet that fails to load
  const result = await page.evaluate(async ({ src, mapLibre, css }: { src: string; mapLibre: string; css: string }) => {
    const { loadMapLibre } = await import(/* @vite-ignore */ src);
    const tries: string[] = [];
    for (let i = 0; i < 2; i++) {
      try { await loadMapLibre({ module: `${mapLibre}?try=${i}`, css: '/missing.css' }); tries.push('loaded'); } catch { tries.push('failed'); }
    }
    const failedLinks = document.querySelectorAll('link[href$="/missing.css"]').length;
    // the same file with another ?v= (a new release): not added twice
    await loadMapLibre({ module: `${mapLibre}?try=ok`, css: `${css}?v=1` });
    await loadMapLibre({ module: `${mapLibre}?try=ok2`, css: `${css}?v=2` });
    return { tries, failedLinks, kept: document.querySelectorAll('link[href*="maplibre-gl.css"]').length };
  }, { src, mapLibre, css });
  // without the fix the second try found the failed <link> and "loaded" without the CSS
  expect(result).toEqual({ tries: ['failed', 'failed'], failedLinks: 0, kept: 1 });
});
