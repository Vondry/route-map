import type { Page } from '@playwright/test';
import { test, expect, openExample } from './offline';

type Ex = { map: import('../../src/index').RouteMap; data: import('../../src/index').RouteData; pointAt: typeof import('../../src/index').pointAt };
const highest = (points: string) => Math.min(...points.trim().split(/\s+/).map((p) => Number(p.split(',')[1])));
const profileLine = (page: Page) => page.locator('#profile svg polyline').first().getAttribute('points');

test('the server\'s pictures lie where the map and the profile draw the route', async ({ page }) => {
  const html = await (await page.request.get('/server/')).text();
  const summit = highest(html.match(/data-part="profile-svg".*?<polyline points="([^"]+)"/s)![1]!);
  await openExample(page, 'server');
  const { points, off } = await page.evaluate(() => {
    const { map, data, pointAt } = (window as unknown as { example: Ex }).example;
    const frame = map.map!.getCanvas().getBoundingClientRect();
    const picture = document.querySelector<SVGPolylineElement>('#placeholder polyline')!;
    const drawn = [...picture.points].map((p) => p.matrixTransform(picture.getScreenCTM()!));
    // how far each point of the picture is from the map's line, sampled closer than a pixel
    const line = Array.from({ length: 8000 }, (_, i) => map.map!.project(pointAt(data.line, (i / 7999) * data.length)));
    return { points: drawn.length, off: Math.max(...drawn.map((p) => Math.min(...line.map((q) => Math.hypot(q.x - p.x + frame.left, q.y - p.y + frame.top))))) };
  });
  expect(points).toBeGreaterThan(50);
  expect(off, 'px from the map\'s line').toBeLessThan(1);
  await expect(page.locator('#profile svg')).toHaveCount(1); // the live one, in place of the picture
  expect(Math.abs(highest((await profileLine(page))!) - summit), 'px between the summits').toBeLessThan(1);
  await expect(page.locator('#placeholder')).toBeHidden();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the route and its profile are seen', async ({ page }) => {
    await page.goto('/server/');
    await expect(page.getByRole('img', { name: 'The route on a map' })).toBeVisible();
    await expect(page.locator('#profile svg')).toBeVisible();
    expect(highest((await profileLine(page))!)).toBeGreaterThan(0);
  });
});
