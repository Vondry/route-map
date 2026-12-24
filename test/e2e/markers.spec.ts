import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, openExample } from './offline';

const ROUTES = ['route-50', 'route-100', 'route-200', 'variant-100A'];
// a pocket map (99 × 95 mm at 96 dpi less its border), a phone, a desktop
const SIZES: [string, number, number][] = [['pocket', 360, 345], ['phone', 358, 320], ['desktop', 1000, 520]];

type Box = { x0: number; y0: number; x1: number; y1: number; part: string | null };

/** The markers' boxes in the map's pixels: arrows as the square their icon fills, others as drawn. */
const boxes = (page: Page) => page.evaluate(() => {
  const container = document.getElementById('map')!;
  const frame = container.getBoundingClientRect();
  return [...container.querySelectorAll<HTMLElement>('.maplibregl-marker')].filter((el) => !el.hidden).map((el) => {
    const r = el.getBoundingClientRect();
    return { x0: r.left - frame.left, y0: r.top - frame.top, x1: r.right - frame.left, y1: r.bottom - frame.top, part: el.getAttribute('data-part') };
  });
});

const overlap = (a: Box, b: Box) => a.x1 > b.x0 && a.x0 < b.x1 && a.y1 > b.y0 && a.y0 < b.y1;

for (const route of ROUTES) {
  for (const [size, w, h] of SIZES) {
    test(`${route} on a ${size} map: at least the minimum of arrows, covering no pin, label or other arrow`, async ({ page }) => {
      await openExample(page, 'blocks', `route=${route}&w=${w}&h=${h}`);
      const all = await boxes(page);
      const arrows = all.filter((b) => b.part === 'arrow');
      const kms = all.filter((b) => b.part === 'km-label');
      const pins = all.filter((b) => b.part === null);
      expect(arrows.length, 'arrows').toBeGreaterThanOrEqual(3);
      for (const a of arrows) {
        expect(a.x0, 'inside the map').toBeGreaterThanOrEqual(0);
        expect(a.y0).toBeGreaterThanOrEqual(0);
        expect(a.x1).toBeLessThanOrEqual(w);
        expect(a.y1).toBeLessThanOrEqual(h);
        expect(pins.some((p) => overlap(a, p)), 'an arrow on a pin').toBe(false);
        expect(kms.some((k) => overlap(a, k)), 'an arrow on a km label').toBe(false);
        expect(arrows.some((b) => b !== a && overlap(a, b)), 'arrows on each other').toBe(false);
      }
      for (const k of kms) expect(pins.some((p) => overlap(k, p)), 'a km label on a pin').toBe(false);
    });
  }
}

test('the map labels make room for the arrows', async ({ page }) => {
  await openExample(page, 'blocks', 'route=route-200&w=360&h=345');
  // the labels are placed again when the obstacles' data has reached MapLibre's worker: a frame or two later
  const covered = () => page.evaluate(() => {
    const { map } = (window as unknown as { example: { map: import('maplibre-gl').Map } }).example;
    const container = map.getContainer();
    const frame = container.getBoundingClientRect();
    return [...container.querySelectorAll<HTMLElement>('[data-part="arrow"]')].filter((el) => {
      const r = el.firstElementChild!.getBoundingClientRect();
      const box: [[number, number], [number, number]] = [[r.left - frame.left, r.top - frame.top], [r.right - frame.left, r.bottom - frame.top]];
      return map.queryRenderedFeatures(box, { layers: ['place-label', 'route-places-villages', 'route-places-towns'] }).length > 0;
    }).length;
  });
  await expect.poll(covered, { timeout: 5000 }).toBe(0);
});

test('a route across the 180° meridian is framed whole, with its arrows on both sides of it', async ({ page }) => {
  await openExample(page, 'vanilla');
  const seen = await page.evaluate(async (src) => {
    const { fromCoordinates } = await import(/* @vite-ignore */ src) as typeof import('../../src/input');
    const { rm } = (window as unknown as { example: { rm: import('../../src/index').RouteMap } }).example;
    const points = Array.from({ length: 200 }, (_, i) => { const lng = 179.7 + i * 0.003; return [lng > 180 ? lng - 360 : lng, -17 + 0.05 * Math.sin(i / 15), 10]; });
    await rm.show(fromCoordinates(points));
    const map = rm.map!;
    const settled = async () => { for (let i = 0; i < 2; i++) await new Promise((resolve) => { map.once('idle', resolve); map.triggerRepaint(); }); };
    const arrows = () => {
      const frame = map.getContainer().getBoundingClientRect();
      return [...map.getContainer().querySelectorAll('[data-part="arrow"]')].filter((el) => { const r = el.getBoundingClientRect(); return r.left >= frame.left && r.right <= frame.right; }).length;
    };
    await settled();
    const out = [{ zoom: map.getZoom(), arrows: arrows() }];
    for (const lng of [-179.85, 179.85]) {
      map.jumpTo({ center: [lng, -17] });
      await settled();
      out.push({ zoom: map.getZoom(), arrows: arrows() });
    }
    return out;
  }, `/@fs${resolve('src/input.ts')}`);
  for (const { zoom, arrows } of seen) {
    expect(zoom).toBeGreaterThan(7); // not the whole world
    expect(arrows).toBeGreaterThan(0);
  }
});

test('on a map the visitor has turned the arrows point along the road', async ({ page }) => {
  await openExample(page, 'blocks');
  for (const bearing of [0, 90, 200]) {
    const off = await page.evaluate(async ({ bearing, src }) => {
      const { pointAt } = await import(/* @vite-ignore */ src) as typeof import('../../src/index');
      const { map, track, data } = (window as unknown as { example: { map: import('maplibre-gl').Map; track: import('../../src/index').TrackMarkers; data: import('../../src/index').RouteData } }).example;
      map.setBearing(bearing);
      for (let settled = 0; settled < 2; settled++) await new Promise((resolve) => { map.once('idle', resolve); map.triggerRepaint(); });
      const frame = map.getContainer().getBoundingClientRect();
      const drawn = [...document.querySelectorAll<HTMLElement>('[data-part="arrow"]')].map((arrow) => {
        const box = arrow.getBoundingClientRect();
        const turned = new DOMMatrix(getComputedStyle(arrow).transform);
        const icon = Number((arrow.firstElementChild as SVGElement).style.transform.match(/-?\d+/)![0]);
        return { x: box.x + box.width / 2 - frame.x, y: box.y + box.height / 2 - frame.y, angle: icon + (Math.atan2(turned.b, turned.a) * 180) / Math.PI };
      });
      return track.arrows().map((km) => {
        const [at, from, to] = [km, km - 0.2, km + 0.2].map((k) => map.project(pointAt(data.line, k))) as unknown as Record<'x' | 'y', number>[] & { 0: Record<'x' | 'y', number>; 1: Record<'x' | 'y', number>; 2: Record<'x' | 'y', number> };
        const arrow = drawn.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0]!;
        const road = (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI;
        return Math.abs(((arrow.angle - road + 1260) % 360) - 180);
      });
    }, { bearing, src: `/@fs${resolve('src/index.ts')}` });
    expect(off.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...off), `degrees off the road at bearing ${bearing}`).toBeLessThan(12);
  }
});

test('zooming in keeps the arrows where they were', async ({ page }) => {
  test.slow(); // four routes, each zoomed twice: near 30 s on CI's two cores, drawn in software
  type Example = { map: import('maplibre-gl').Map; track: { arrows(): number[] }; data: { line: number[][]; length: number } };
  let kept = 0;
  let seen = 0;
  for (const route of ['route-50', 'route-100', 'route-200', 'variant-100A']) {
    await openExample(page, 'blocks', `route=${route}&w=1000&h=520`);
    for (const share of [0.25, 0.75]) {
      // zoomed in around a point of the route, so most of its arrows stay in view
      const result = await page.evaluate(async (share) => {
        const { map, track, data } = (window as unknown as { example: Example }).example;
        const at = (k: number) => { const p = data.line.find((q) => q[3]! >= k)!; return [p[0]!, p[1]!] as [number, number]; };
        await new Promise((r) => { map.once('idle', r); map.triggerRepaint(); });
        const before = track.arrows();
        const draw = new Promise((r) => map.once('idle', () => requestAnimationFrame(r)));
        map.zoomTo(map.getZoom() + 1, { duration: 0, around: at(data.length * share) });
        await draw;
        await new Promise((r) => map.once('idle', r));
        const after = track.arrows();
        // the arrows of before that are well inside the zoomed view (an arrow near the edge may go: it would be cut)
        const { width, height } = map.getContainer().getBoundingClientRect();
        const inside = before.filter((k) => { const p = map.project(at(k)); return p.x > 60 && p.y > 60 && p.x < width - 60 && p.y < height - 60; });
        map.zoomTo(map.getZoom() - 1, { duration: 0 });
        await new Promise((r) => map.once('idle', r));
        return { inside: inside.length, kept: inside.filter((k) => after.includes(k)).length };
      }, share);
      seen += result.inside;
      kept += result.kept;
    }
  }
  expect(seen, 'arrows inside the zoomed views').toBeGreaterThan(5);
  expect(kept / seen, `kept ${kept} of ${seen}`).toBeGreaterThanOrEqual(0.8);
});
