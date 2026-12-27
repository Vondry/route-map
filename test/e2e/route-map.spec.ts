import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, openExample } from './offline';

type Ex = { rm: import('../../src/index').RouteMap; log: [string, unknown?][]; show(name: string): Promise<void> };
const ex = <T>(page: Page, fn: (e: Ex) => T | Promise<T>) => page.evaluate(`(${fn.toString()})(window.example)`) as Promise<T>;

test.beforeEach(async ({ page }) => {
  // count the WebGL contexts the page makes
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    (window as unknown as { __contexts: number }).__contexts = 0;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/.test(type) && !(this as unknown as { __counted?: boolean }).__counted) {
        (this as unknown as { __counted?: boolean }).__counted = true;
        (window as unknown as { __contexts: number }).__contexts += 1;
      }
      return (getContext as (...args: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof getContext;
  });
});

test('the first route: drawn, then live; pins, arrows, km labels, places, the placeholder fades', async ({ page }) => {
  await openExample(page, 'vanilla');
  await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'live');
  await expect(page.locator('#placeholder')).toHaveCSS('opacity', '0');
  expect(await page.locator('#map [data-part="pin"]').count()).toBeGreaterThan(0);
  expect(await page.locator('#map [data-part="arrow"]').count()).toBeGreaterThanOrEqual(3);
  expect(await page.locator('#map [data-part="km-label"]').count()).toBeGreaterThan(0);
  expect(await ex(page, (e) => e.rm.map!.getLayer('route-places-towns') !== undefined)).toBe(true);
  expect(await ex(page, (e) => e.log.map(([t]) => t))).toEqual(['map', 'route', 'live']);
  await expect(page.locator('.maplibregl-ctrl-attrib')).not.toHaveAttribute('open', '');
});

test('another route on the kept map: no old line, no camera flight, the same WebGL context', async ({ page }) => {
  await openExample(page, 'vanilla');
  await page.evaluate(() => { (document.querySelector('#map canvas') as HTMLCanvasElement & { __mine?: boolean }).__mine = true; });
  const watched = await page.evaluate(() => {
    const { rm } = (window as unknown as { example: Ex }).example;
    const map = rm.map!;
    const seen: { opacity: unknown; center: [number, number] }[] = [];
    // every frame drawn until the new route is live: the route's opacity and where the camera is
    map.on('render', () => seen.push({ opacity: map.getPaintProperty('route-line', 'line-opacity'), center: map.getCenter().toArray() as [number, number] }));
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    return true;
  });
  expect(watched).toBe(true);
  await page.getByRole('button', { name: '200 km' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  const result = await page.evaluate(() => {
    const { rm } = (window as unknown as { example: Ex }).example;
    const seen = (window as unknown as { __seen: { opacity: unknown; center: [number, number] }[] }).__seen;
    const [w, s, e, n] = rm.data!.bbox;
    const inside = ([lng, lat]: [number, number]) => lng > w && lng < e && lat > s && lat < n;
    const liveAt = seen.findIndex((f) => f.opacity !== 0);
    return { frames: seen.length, beforeLive: seen.slice(0, Math.max(0, liveAt)), allInside: seen.every((f) => inside(f.center)), length: rm.data!.length };
  });
  expect(result.length).toBeGreaterThan(150);
  expect(result.beforeLive.every((f) => f.opacity === 0), 'the route transparent until drawn').toBe(true);
  expect(result.allInside, 'every frame already at the new route: no flight').toBe(true);
  expect(await page.evaluate(() => (document.querySelector('#map canvas') as HTMLCanvasElement & { __mine?: boolean }).__mine), 'the same canvas').toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __contexts: number }).__contexts)).toBe(1);
});

test('a route is live with its arrows and labels in place, without waiting for label fades', async ({ page }) => {
  await openExample(page, 'vanilla');
  const result = await page.evaluate(async () => {
    const { rm, show } = (window as unknown as { example: Ex }).example;
    const map = rm.map! as import('maplibre-gl').Map & { _fadeDuration: number };
    // the example's map has no fade; one nobody could miss: waiting for it takes 3 s and more
    map._fadeDuration = 3000;
    const labels = () => map.queryRenderedFeatures({ layers: map.getStyle().layers.filter((l) => l.type === 'symbol').map((l) => l.id) })
      .map((f) => `${f.layer.id} ${JSON.stringify(f.properties)}`).sort();
    const arrows = () => [...map.getContainer().querySelectorAll('[data-part="arrow"]')].map((el) => (el as HTMLElement).style.transform);
    const from = performance.now();
    await show('route-200');
    const ms = performance.now() - from;
    const at = { fade: map._fadeDuration, labels: labels(), arrows: arrows() };
    await new Promise((resolve) => setTimeout(resolve, 500));
    return { ms, at, later: { fade: map._fadeDuration, labels: labels(), arrows: arrows() } };
  });
  expect(result.ms).toBeLessThan(2500);
  expect(result.at.arrows.length).toBeGreaterThanOrEqual(3);
  expect(result.at.labels.length).toBeGreaterThan(0);
  expect(result.later, 'nothing moves once the route is live').toEqual(result.at);
  expect(result.later.fade, "the map's own fade again").toBe(3000);
});

test('park and attach keep the map alive; a stretch, a note and the back button', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse');
  await openExample(page, 'vanilla');
  await page.getByRole('button', { name: 'another page' }).click();
  await expect(page.locator('#route-map-park canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'back to the route' }).click();
  await expect(page.locator('#map canvas')).toHaveCount(1);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  expect(await page.evaluate(() => (window as unknown as { __contexts: number }).__contexts)).toBe(1);

  // the profile drives the map
  const box = (await page.locator('#profile').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 50, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('#back')).toBeVisible();
  await expect.poll(() => ex(page, (e) => e.rm.map!.getPaintProperty('route-line', 'line-opacity'))).toBe(0.35);
  await page.locator('#back').click();
  await expect(page.locator('#back')).toBeHidden();
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
  expect(await ex(page, (e) => e.log.at(-1)![0])).toBe('whole');

  // a note up close with its popup
  await page.locator('[data-note="0"]').click();
  await expect(page.locator('.maplibregl-popup')).toBeVisible();
  await expect(page.locator('#back')).toBeVisible();
  await page.locator('#back').click();
  await expect(page.locator('.maplibregl-popup')).toHaveCount(0);
});

test('destroy leaves nothing behind', async ({ page }) => {
  await openExample(page, 'vanilla');
  await ex(page, (e) => e.rm.destroy());
  await expect(page.locator('#map .maplibregl-marker')).toHaveCount(0);
  await expect(page.locator('#map canvas')).toHaveCount(0);
});

/** Chromium encodes a canvas' toBlob() when it is idle, else after some 7 s. */
const ENCODED = { timeout: 15_000 };

test('a map for paper: at print resolution, every other km label on a small map, refit, its picture', async ({ page }) => {
  await openExample(page, 'print');
  const ratio = await page.evaluate(() => {
    const canvas = document.querySelector('#sheet canvas') as HTMLCanvasElement;
    return canvas.width / canvas.clientWidth;
  });
  expect(ratio).toBeGreaterThanOrEqual(2);
  const labels = await page.locator('#sheet [data-part="km-label"]').allTextContents();
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.every((t) => /^\d+ km$/.test(t) && Number.parseInt(t, 10) % 20 === 0)).toBe(true);
  expect(await page.locator('#sheet [data-part="arrow"]').count()).toBeGreaterThanOrEqual(3);
  await page.locator('#wider').click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  await page.locator('#copy').click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', /\d+/, ENCODED);
  expect(Number(await page.locator('body').getAttribute('data-copied'))).toBeGreaterThan(5000);
});

test('a map for paper writes out the credit of its data', async ({ page }) => {
  await page.route((url) => url.pathname === '/style.json', async (route) => {
    const style = await (await route.fetch()).json();
    style.sources.places.attribution = '© Test contributors';
    await route.fulfill({ json: style });
  });
  await openExample(page, 'print');
  await expect(page.locator('#sheet .maplibregl-ctrl-attrib-inner')).toBeVisible(); // not folded behind an ⓘ
  await expect(page.locator('#sheet .maplibregl-ctrl-attrib-inner')).toContainText('© Test contributors');
  await page.locator('#copy').click();
  await expect(page.locator('figcaption')).toContainText('© Test contributors', ENCODED);
});

test('refit() with other km labels resolves with the final picture', async ({ page }) => {
  await openExample(page, 'print');
  const final = await page.evaluate(async () => {
    const { print } = (window as unknown as { example: { print: import('../../src/index').StaticRouteMap } }).example;
    const picture = () => print.map.getCanvas().toDataURL();
    const sheet = document.getElementById('sheet')!;
    const out: boolean[] = [];
    for (const [size, kmLabelRoom] of [['900px', 1], ['900px', 5000], ['900px', 1]] as const) {
      sheet.style.width = size;
      sheet.style.height = size;
      await print.refit({ kmLabelRoom });
      const then = picture();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      out.push(then === picture());
    }
    return out;
  });
  expect(final).toEqual([true, true, true]);
});

test('the route\'s colour: any of CSS, a variable of the page; what is none gives the default, never a missing line', async ({ page }) => {
  await openExample(page, 'vanilla');
  const colors = await page.evaluate(async () => {
    const { rm } = (window as unknown as { example: Ex }).example;
    document.documentElement.style.setProperty('--brand', 'rebeccapurple');
    const out: Record<string, unknown> = {};
    for (const color of ['#007942', 'var(--brand)', 'var(--missing)', 'banana', 'url(x)', 'oklch(0.6 0.1 150)']) {
      await rm.show({ ...rm.data!, color });
      out[color] = rm.map!.getPaintProperty('route-line', 'line-color');
    }
    return out;
  });
  expect(colors).toEqual({
    '#007942': '#007942', 'var(--brand)': '#663399', 'var(--missing)': '#1f5fa8', banana: '#1f5fa8', 'url(x)': '#1f5fa8',
    'oklch(0.6 0.1 150)': expect.stringMatching(/^(rgba\(81,145,96,1\)|#519160)$/), // in sRGB, as the browser writes it
  });
});

test('a hostile recording (2 million km in 5 kB) does not stop the page', async ({ page }) => {
  await openExample(page, 'vanilla');
  const seen = await page.evaluate(async () => {
    const { rm } = (window as unknown as { example: Ex }).example;
    const line = Array.from({ length: 101 }, (_, i) => [i % 2 ? 180 : 0, 0, i % 7, i * 20_015.1] as [number, number, number, number]);
    await rm.show({ line, profile: line.map((p) => [p[3], p[2]] as [number, number]), length: 2_001_510, bbox: [0, 0, 180, 0], notes: [], color: '#007942' });
    return document.querySelectorAll('#map [data-part="km-label"]').length;
  });
  expect(seen).toBeLessThanOrEqual(100);
});

test('after park and attach the map follows its container\'s size again', async ({ page }) => {
  await openExample(page, 'vanilla');
  await page.getByRole('button', { name: 'another page' }).click();
  await page.getByRole('button', { name: 'back to the route' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  const canvasHeight = () => page.evaluate(() => (document.querySelector('#map canvas') as HTMLCanvasElement).clientHeight);
  // (not 300 px: MapLibre's own size for a container without a height)
  await expect.poll(canvasHeight).toBe(420);
  await page.evaluate(() => { document.getElementById('map')!.style.height = '560px'; });
  await expect.poll(canvasHeight).toBe(560);
});

test('a parked map keeps its picture when the page gets another <body>', async ({ page }) => {
  await openExample(page, 'vanilla');
  const size = () => page.evaluate(() => { const canvas = (window as unknown as { example: Ex }).example.rm.map!.getCanvas(); return [canvas.isConnected, canvas.width, canvas.height]; });
  const before = await size();
  await page.evaluate(() => {
    (window as unknown as { example: Ex }).example.rm.park();
    const next = document.createElement('body'); // as Turbo Drive does
    next.innerHTML = '<div id="next" style="height:420px"></div>';
    document.body.replaceWith(next);
  });
  await page.waitForTimeout(300); // a resize would come with the next frames
  expect(await size()).toEqual(before);
  await page.evaluate(() => (window as unknown as { example: Ex }).example.rm.attach(document.getElementById('next')!));
  await expect(page.locator('#next canvas')).toBeVisible();
});

test('a credit the host wants written out is, also on a narrow map; else it is folded', async ({ page }) => {
  await page.goto('/on-demand/?style=/style.json');
  const shown = await page.evaluate(async (src) => {
    const { createRouteMap } = await import(/* @vite-ignore */ src) as typeof import('../../src/index');
    const { map, data } = (window as unknown as { example: { map: import('../../src/index').RouteMap; data: import('../../src/index').RouteData } }).example;
    const lib = new Promise<typeof import('maplibre-gl')>((resolve) => { map.on('map', (made) => resolve(made.lib)); });
    document.getElementById('map')!.scrollIntoView();
    const style = await (await fetch('/style.json')).json();
    style.sources.places.attribution = '© OpenStreetMap contributors';
    const seen: boolean[] = [];
    for (const compact of [false, true]) {
      const box = document.createElement('div');
      box.style.cssText = 'width:340px;height:300px';
      document.body.append(box);
      const rm = createRouteMap(box, { lib: await lib, styleUrl: style, language: 'en', mapOptions: { attributionControl: { compact } } });
      await rm.show(data);
      seen.push(getComputedStyle(box.querySelector('.maplibregl-ctrl-attrib-inner')!).display !== 'none');
      rm.destroy();
    }
    return seen;
  }, `/@fs${resolve('src/index.ts')}`);
  expect(shown).toEqual([true, false]);
});

test('a file with 20,000 waypoints: the page stays alive, the others are points with a popup', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName !== 'chromium', 'the same code');
  await openExample(page, 'vanilla');
  const seen = await page.evaluate(async (src) => {
    const { fromGpx } = await import(/* @vite-ignore */ src) as typeof import('../../src/index');
    const { rm } = (window as unknown as { example: Ex }).example;
    const file = await (await fetch('/gpx/route-50.gpx')).text();
    const waypoints = Array.from({ length: 20_000 }, (_, i) => `<wpt lat="${49.24 + (i % 199) / 2000}" lon="${16.05 + (i % 307) / 2100}"><name>W${i}</name></wpt>`).join('');
    const data = fromGpx(file.replace('<trk>', `${waypoints}<trk>`));
    await rm.show(data);
    rm.focusNote(15_001); // (the file has a waypoint of its own before them)
    return { pins: document.querySelectorAll('#map [data-part="pin"]').length, popup: document.querySelector('.maplibregl-popup')?.textContent };
  }, `/@fs${resolve('src/index.ts')}`);
  expect(seen).toEqual({ pins: 1000, popup: 'W15000' });
});

test('a file that declares entities is refused by every browser: Safari would write them all out; HTML in a text is text', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the same engines');
  await page.goto('/index.html');
  const said = await page.evaluate(async (src) => {
    const { fromGpx } = await import(/* @vite-ignore */ src) as typeof import('../../src/index');
    const entity = `<!DOCTYPE gpx [<!ENTITY a "${'x'.repeat(1000)}">]>`;
    const read = (head: string, name: string) => {
      try {
        return fromGpx(`${head}<gpx><wpt lat="49" lon="16"><name>${name}</name></wpt><rte><rtept lat="49" lon="16"/><rtept lat="49.1" lon="16"/></rte></gpx>`).notes[0]!.title!.length;
      } catch (error) { return String(error); }
    };
    return [read('', '<![CDATA[<!DOCTYPE html><b>Hut</b>]]>'), read(entity, '&a;'.repeat(20_000))];
  }, `/@fs${resolve('src/index.ts')}`);
  expect(said).toEqual([25, 'Error: route-map: not a valid GPX file (it declares entities)']);
});

test('a note over maxPins is a point on the map: a click opens its popup, the next route takes it away', async ({ page, isMobile }) => {
  await page.goto('/on-demand/?style=/style.json');
  const at = await page.evaluate(async (src) => {
    const { createRouteMap } = await import(/* @vite-ignore */ src) as typeof import('../../src/index');
    const { map, data } = (window as unknown as { example: { map: import('../../src/index').RouteMap; data: import('../../src/index').RouteData } }).example;
    const lib = new Promise<typeof import('maplibre-gl')>((resolve) => { map.on('map', (made) => resolve(made.lib)); });
    document.getElementById('map')!.scrollIntoView();
    const box = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'points' }));
    box.style.cssText = 'width:340px;height:300px';
    const rm = createRouteMap(box, { lib: await lib, styleUrl: '/style.json', language: 'en', maxPins: 0, features: { arrows: false, kmLabels: false } });
    const shown = { ...data, notes: [{ type: 'info', title: '<b>Lookout</b>', lat: 49.32, lng: 16.0 }] };
    await rm.show(shown);
    Object.assign(window, { points: { rm, shown } });
    box.scrollIntoView();
    const { x, y } = rm.map!.project([16.0, 49.32]);
    return { x, y };
  }, `/@fs${resolve('src/index.ts')}`);
  await expect(page.locator('#points [data-part="pin"]')).toHaveCount(0);
  if (isMobile) await page.locator('#points').tap({ position: at }); else await page.locator('#points').click({ position: at });
  await expect(page.locator('#points .maplibregl-popup')).toHaveText('<b>Lookout</b>'); // as text
  await page.evaluate(() => { const { rm, shown } = (window as unknown as { points: { rm: import('../../src/index').RouteMap; shown: import('../../src/index').RouteData } }).points; return rm.show({ ...shown, notes: [] }); });
  await expect(page.locator('#points .maplibregl-popup')).toHaveCount(0);
});

test('attach to another container without park: the map fills it', async ({ page }) => {
  await openExample(page, 'vanilla');
  await page.evaluate(() => {
    const next = Object.assign(document.createElement('div'), { id: 'next' });
    next.style.cssText = 'width:300px;height:360px';
    document.body.append(next);
    (window as unknown as { example: Ex }).example.rm.attach(next);
  });
  await expect.poll(() => page.evaluate(() => {
    const canvas = document.querySelector('#next canvas') as HTMLCanvasElement | null;
    return [canvas?.clientWidth, canvas?.clientHeight];
  })).toEqual([300, 360]);
});

test('a style that does not load: the page hears why, a working one brings the route', async ({ page }) => {
  await page.route((url) => url.pathname === '/broken.json', (route) => route.fulfill({ status: 500, body: '' }));
  await page.goto('/vanilla/?style=/broken.json');
  await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'error');
  await ex(page, (e) => { e.rm.map!.setStyle('/style.json'); });
  await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'live');
});

test('a worker blocked by the Content-Security-Policy: the page hears why instead of waiting for ever', async ({ page }) => {
  await page.route((url) => url.pathname === '/vanilla/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': "worker-src 'none'" } });
  });
  await page.goto('/vanilla/?style=/style.json');
  // MapLibre 6 says so at once, 5 not at all: the route map waits 15 s for the worker
  await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'error', { timeout: 25_000 });
  await expect(page.locator('#map canvas')).toHaveCount(1);
});
