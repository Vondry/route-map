import AxeBuilder from '@axe-core/playwright';
import { existsSync } from 'node:fs';
import { test, expect, openExample } from './offline';

test('start: a GPX file and one call draw the route, its stop and the profile', async ({ page }) => {
  await openExample(page, 'start');
  await expect(page.locator('#map [data-part="pin"][data-type="food"]')).toHaveCount(1);
  await expect(page.locator('#map [data-part="pin"][data-type="food"]')).toHaveAttribute('aria-label', /Pyšel/);
  await expect(page.locator('#profile svg [data-part="profile-line"]')).toHaveCount(1);
  await expect(page.locator('[data-part="profile-status"]')).toHaveAttribute('data-state', 'empty');
  expect(await page.locator('#map [data-part="arrow"]').count()).toBeGreaterThanOrEqual(3);
});

test('tailwind: the classes map puts utilities on the parts, Tailwind styles them', async ({ page }) => {
  await openExample(page, 'tailwind');
  const pin = page.locator('#map [data-part="pin"][data-type="food"]').first();
  await expect(pin).toHaveClass(/rounded-full/);
  await expect(pin).toHaveCSS('background-color', /rgb\(0, 122, 85\)|oklch\(0\.508/); // emerald-700
  await expect(page.locator('[data-part="km-label"]').first()).toHaveCSS('font-weight', '700');
});

test('bem: BEM names on the parts, German texts and MapLibre controls', async ({ page, isMobile }) => {
  await openExample(page, 'bem');
  await expect(page.locator('.ride-map__pin').first()).toBeVisible();
  await expect(page.locator('.ride-map__km').first()).toHaveCSS('background-color', 'rgb(255, 251, 232)');
  await expect(page.locator('.ride-profile__status')).toContainText(isMobile ? 'Fingern' : 'Ziehen');
  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveAttribute('title', 'Vergrößern');
  await expect(page.locator('.ride-map__km').first()).toHaveText(/^\d+ km$/);
});

test('custom notes: own types, pins and km steps; the huts are the stops', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a mouse click on the profile');
  await openExample(page, 'custom-notes');
  await expect(page.locator('#map [data-part="pin"]')).toHaveText(['🥾', '🛖', '🛖', '🔭']);
  await expect(page.locator('#map [data-part="pin"][data-type="hut"]').first()).toHaveAttribute('aria-label', 'Mountain hut');
  const steps = (await page.locator('[data-part="km-label"]').allTextContents()).map((t) => Number.parseInt(t, 10));
  expect(steps.every((k) => k % 5 === 0)).toBe(true);
  expect(steps.some((k) => k % 10 === 5)).toBe(true);
  await expect(page.locator('[data-part="profile-status"]')).toHaveText('Drag along the profile, or click between two huts.');
  const box = (await page.locator('#profile svg').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height / 2);
  await expect(page.locator('[data-part="stretch-names"]')).toHaveText('Pyšel → Second hut');
});

test('existing map: the route on the host\'s map, no second map, its controls kept', async ({ page }) => {
  await openExample(page, 'existing-map');
  await expect(page.locator('canvas.maplibregl-canvas')).toHaveCount(1);
  await expect(page.locator('.maplibregl-ctrl-scale')).toHaveCount(1);
  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { example: { host: import('maplibre-gl').Map } }).example.host.getLayer('route-line') !== undefined)).toBe(true);
});

const axe = async (page: import('@playwright/test').Page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze())
    .violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

for (const name of ['start', 'server', 'tailwind', 'bem', 'vanilla', 'profile', 'custom-notes']) {
  test(`accessibility: ${name} has no WCAG 2.1 A/AA violations, also with a stretch and its climb shown`, async ({ page }) => {
    await openExample(page, name);
    expect(await axe(page)).toEqual([]);
    // a stretch picked: the clear button and the climb buttons are shown
    const profile = page.locator('#profile svg, svg#profile').first();
    await profile.scrollIntoViewIfNeeded();
    const box = (await profile.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.05, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    const clear = page.locator('[data-part="profile-clear"], #clear').first();
    await expect(clear).toBeVisible();
    await expect(clear).toHaveAccessibleName(/^(Show the whole route|Ganze Strecke zeigen|Zobrazit celou trasu)$/);
    const climb = page.locator('[data-part="climb-button"]').first();
    if (await climb.count()) await climb.click();
    expect(await axe(page)).toEqual([]);
  });
}

for (const name of ['print', 'existing-map', 'blocks']) {
  test(`accessibility: ${name} has no WCAG 2.1 A/AA violations`, async ({ page }) => {
    await openExample(page, name);
    expect(await axe(page)).toEqual([]);
  });
}

test.describe('on demand: a map far down the page', () => {
  const live = (page: import('@playwright/test').Page) => expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'live', { timeout: 20_000 });
  /** Where everything on the page stands, from its top. */
  const places = (page: import('@playwright/test').Page) => page.evaluate(() => ['#map', '#profile', '#after'].map((s) => Math.round(document.querySelector(s)!.getBoundingClientRect().top + scrollY)));

  test('MapLibre is loaded once the map comes near; the profile works before; nothing moves', async ({ page, isMobile }) => {
    const asked: string[] = [];
    page.on('request', (request) => { if (/maplibre-gl|style\.json/.test(new URL(request.url()).pathname)) asked.push(request.url()); });
    await page.goto('/on-demand/?style=/style.json');
    await expect(page.locator('#profile [data-part="profile-line"]')).toHaveCount(1); // the live one
    await expect(page.locator('[data-part="profile-status"]')).toHaveAttribute('data-state', 'empty');
    await page.waitForTimeout(500); // nor does it come later by itself
    expect(asked, 'nothing of the map before it is near').toEqual([]);
    const before = await places(page);

    // a stretch picked before the map is there is on it when it comes
    await page.evaluate(() => (window as unknown as { example: { map: import('../../src/index').RouteMap } }).example.map.select({ a: 10, b: 20 }));
    await expect(page.locator('[data-part="profile-status"]')).toHaveAttribute('data-state', 'selected');
    await page.evaluate(() => (window as unknown as { example: { map: import('../../src/index').RouteMap } }).example.map.select(null));
    expect(await places(page)).toEqual(before);

    await page.locator('#map').scrollIntoViewIfNeeded();
    await expect(page.getByRole('img', { name: 'The route on a map' })).toBeVisible(); // until the map is drawn
    await live(page);
    await expect(page.locator('#placeholder')).toBeHidden();
    await expect(page.locator('#map .maplibregl-ctrl-zoom-in')).toHaveCSS('width', '29px'); // its stylesheet came with it
    expect(await page.locator('#map [data-part="arrow"]').count()).toBeGreaterThanOrEqual(3);
    expect(await places(page), 'the page has not moved').toEqual(before);
    if (!isMobile) expect(await axe(page)).toEqual([]);
  });

  test('MapLibre that cannot be downloaded: the picture and the profile stay', async ({ page }) => {
    await page.route(/maplibre-gl(\.mjs|\.js)/, (route) => route.abort());
    await page.goto('/on-demand/?style=/style.json');
    await page.locator('#map').scrollIntoViewIfNeeded();
    await expect(page.locator('#map')).toHaveAttribute('data-rm-state', 'error', { timeout: 10_000 });
    await expect(page.getByRole('img', { name: 'The route on a map' })).toBeVisible();
    await expect(page.locator('#profile [data-part="profile-line"]')).toHaveCount(1);
  });
});

test('vanilla: of two routes asked for, the last one is shown, also when the first answers later', async ({ page }) => {
  await openExample(page, 'vanilla');
  await page.route('**/routes/route-200.json', async (route) => { await new Promise((resolve) => { setTimeout(resolve, 1000); }); await route.continue(); });
  const late = page.waitForResponse('**/routes/route-200.json');
  await page.getByRole('button', { name: '200 km' }).click();
  await page.locator('[data-route="route-50"]').click();
  await late;
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  expect(await page.evaluate(() => Math.round((window as unknown as { example: { rm: import('../../src/index').RouteMap } }).example.rm.data!.length))).toBe(48);
});

test('the hover line does not speak on every pointer move; the stretch line does', async ({ page }) => {
  await openExample(page, 'start');
  await expect(page.locator('[data-part="profile-hover"]')).not.toHaveAttribute('aria-live', /.*/);
  await expect(page.locator('[data-part="profile-status"]')).toHaveAttribute('aria-live', 'polite');
});

test('visual: the vanilla example with a stretch picked', async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile, 'desktop picture');
  // the pictures differ by platform (fonts, GL): compared where a baseline was made — locally, or by the
  // "Visual baselines" workflow for CI's Linux
  const updating = testInfo.config.updateSnapshots === 'all' || testInfo.config.updateSnapshots === 'changed';
  test.skip(!updating && !existsSync(testInfo.snapshotPath('vanilla-stretch.png')), 'no baseline for this platform yet');
  await page.setViewportSize({ width: 1000, height: 900 });
  await openExample(page, 'vanilla');
  const box = (await page.locator('#profile').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45, box.y + 50, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  // the map frames the stretch, places its arrows, then its labels around them
  for (let settled = 0; settled < 2; settled++) {
    await page.evaluate(() => new Promise((resolve) => { const map = (window as unknown as { example: { rm: import('../../src/index').RouteMap } }).example.rm.map!; map.once('idle', resolve); map.triggerRepaint(); }));
  }
  await expect(page.locator('#page')).toHaveScreenshot('vanilla-stretch.png', { maxDiffPixelRatio: 0.02, animations: 'disabled' });
});

test('print: a style that does not load is an error at once, not a blank map called live', async ({ page }) => {
  await page.route((url) => url.pathname === '/style.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('/print/?style=/style.json');
  await expect(page.locator('#sheet')).toHaveAttribute('data-rm-state', 'error', { timeout: 6000 }); // before readyAfter (8 s)
  await page.waitForTimeout(1000); // nor does it turn live later
  await expect(page.locator('#sheet')).toHaveAttribute('data-rm-state', 'error');
  await expect(page.locator('body')).not.toHaveAttribute('data-state', 'ready');
});

test('existing map: destroy takes the route off and leaves the host its map', async ({ page }) => {
  await openExample(page, 'existing-map');
  const layers = () => page.evaluate(() => (window as unknown as { example: { host: import('maplibre-gl').Map } }).example.host.getStyle().layers.map((l) => l.id));
  expect(await layers()).toContain('route-line');
  await page.evaluate(() => (window as unknown as { example: { rm: { destroy(): void } } }).example.rm.destroy());
  expect(await layers()).toEqual(['background', 'place-label']);
  await expect(page.locator('canvas.maplibregl-canvas')).toHaveCount(1);
  await expect(page.locator('[data-part="pin"], [data-part="arrow"], [data-part="km-label"]')).toHaveCount(0);
  // the host's map still works
  await page.evaluate(() => new Promise((resolve) => { const { host } = (window as unknown as { example: { host: import('maplibre-gl').Map } }).example; host.once('idle', resolve); host.zoomIn({ duration: 0 }); }));
});

test('examples: a note title is text, not markup; an unknown ?lang= falls back to Czech', async ({ page }) => {
  await page.route('**/routes/route-50.json', async (route) => {
    const data = await (await route.fetch()).json();
    data.notes[0].title = '<img src=x onerror="window.__xss=1">Start';
    await route.fulfill({ json: data });
  });
  await openExample(page, 'vanilla');
  await expect(page.locator('[data-note="0"]')).toHaveText('<img src=x onerror="window.__xss=1">Start');
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  await openExample(page, 'profile', 'lang=../../../package.json%23');
  await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
});
