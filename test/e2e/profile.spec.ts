import type { Page } from '@playwright/test';
import { test, expect, openExample } from './offline';
import { drag, fingers, pinch } from './touch';

type Log = [string, unknown, unknown?][];
const log = (page: Page) => page.evaluate(() => (window as unknown as { example: { log: Log } }).example.log);
const lastSelect = async (page: Page) => (await log(page)).filter(([type]) => type === 'select').at(-1);
/** The last 'select' once it has the `fit` (the profile tells the map at the next frame). */
const selected = async (page: Page, fit: string | null) => {
  await expect.poll(async () => (await lastSelect(page))?.[2]).toBe(fit);
  return (await lastSelect(page))!;
};
/** A point of the profile at a share of its width, in the middle of its height. */
const at = async (page: Page, share: number) => {
  const box = (await page.locator('#profile').boundingBox())!;
  return { x: box.x + box.width * share, y: box.y + box.height / 2 };
};
/** The share of the route's length at the stops of route-100 (Doubravník, Křižanov). */
const stops = (page: Page) => page.evaluate(() => {
  const { data } = (window as unknown as { example: { data: { notes: { type: string; km?: number }[]; length: number } } }).example;
  return data.notes.filter((n) => n.type === 'food' && n.km != null).map((n) => n.km! / data.length).sort((a, b) => a - b);
});
const routeOpacity = (page: Page) => page.evaluate(() => (window as unknown as { example: { map: import('maplibre-gl').Map } }).example.map.getPaintProperty('route-line', 'line-opacity'));

test.describe('mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'a mouse');

  test('hover shows km and height and moves the dot; leaving hides it', async ({ page }) => {
    await openExample(page, 'profile');
    const p = await at(page, 0.5);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('#hover')).toContainText(/km · \d+ m n\. m\./);
    await expect(page.locator('[data-part="profile-cursor"]')).toHaveAttribute('visibility', 'visible');
    await expect(page.locator('[data-part="dot"]')).toBeVisible();
    await page.mouse.move(p.x, p.y + 200);
    await expect(page.locator('[data-part="dot"]')).toBeHidden();
    const hovers = (await log(page)).filter(([type]) => type === 'hover');
    expect(hovers.at(-1)![1]).toBeNull();
  });

  test('a drag picks a stretch: named in the status, drawn on the map, the rest dimmed, framed', async ({ page }) => {
    await openExample(page, 'profile');
    const [a, b] = [await at(page, 0.2), await at(page, 0.4)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'selected');
    await expect(page.locator('[data-part="stretch-range"]')).toContainText(/\d+,\d–\d+,\d\u00a0km/);
    await expect(page.locator('#clear')).toBeVisible();
    const [, stretch] = await selected(page, 'stretch');
    expect((stretch as { a: number }).a).toBeGreaterThan(15);
    expect(await routeOpacity(page)).toBe(0.35);
  });

  test('a click between two stops picks that stage; a click inside it, ✕ or Esc clears', async ({ page }) => {
    await openExample(page, 'profile');
    const [first, second] = await stops(page);
    const middle = await at(page, (first! + second!) / 2);
    await page.mouse.click(middle.x, middle.y);
    await expect(page.locator('[data-part="stretch-names"]')).toHaveText(/^\S.* → \S.*$/);
    await page.mouse.click(middle.x, middle.y);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
    expect((await lastSelect(page))![2]).toBe('whole');
    expect(await routeOpacity(page)).toBe(1);

    await page.mouse.click(middle.x, middle.y);
    await page.locator('#clear').click();
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
    await expect(page.locator('#clear')).toBeHidden();

    await page.mouse.click(middle.x, middle.y);
    await page.keyboard.press('Escape');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
  });

  test('the climb buttons mark their piece; again or Esc returns to the stretch', async ({ page }) => {
    await openExample(page, 'profile');
    const [a, b] = [await at(page, 0.05), await at(page, 0.95)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await page.mouse.up();
    const climb = page.locator('[data-part="climb-button"][data-mark="climb"]');
    await expect(climb).toHaveAttribute('aria-pressed', 'false');
    await climb.click();
    await expect(climb).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#hover')).toContainText('↑');
    await expect(page.locator('[data-part="profile-mark-line"]')).toHaveCount(1);
    expect(((await lastSelect(page))![1] as { mark: { kind: string } }).mark.kind).toBe('climb');
    const steep = page.locator('[data-mark="max"]');
    await steep.click();
    await expect(steep).toHaveAttribute('aria-pressed', 'true');
    await expect(climb).toHaveAttribute('aria-pressed', 'false');
    await steep.click();
    await expect(page.locator('[data-part="profile-mark-line"]')).toHaveCount(0);
    await climb.click();
    await page.keyboard.press('Escape');
    await expect(climb).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'selected');
    await page.keyboard.press('Escape');
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
  });

  test('keyboard: the climb buttons are in the Tab order and work with Enter', async ({ page }) => {
    await openExample(page, 'profile');
    const [first, second] = await stops(page);
    const middle = await at(page, (first! + second!) / 2);
    await page.mouse.click(middle.x, middle.y);
    await page.locator('[data-part="climb-button"]').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-part="climb-button"]').first()).toHaveAttribute('aria-pressed', 'true');
  });
});

test('the focus ring of the profile is for the keyboard, not for a mouse', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile, 'a mouse and a keyboard');
  await openExample(page, 'profile');
  const profile = page.locator('#profile');
  const focused = () => profile.evaluate((el) => el === document.activeElement);
  // Safari's Tab goes over links and buttons only with Alt (its default setting)
  for (let i = 0; i < 40 && !(await focused()); i++) await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(profile).toBeFocused();
  await expect(profile).not.toHaveCSS('outline-style', 'none');
  await profile.blur();
  const p = await at(page, 0.3);
  await page.mouse.click(p.x, p.y);
  await expect(profile).toBeFocused();
  await expect(profile).toHaveCSS('outline-style', 'none');
});

test('keyboard: Tab to the profile, the arrows move, Shift picks a stretch the map frames, Enter a stage, Esc drops it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a keyboard');
  await openExample(page, 'profile');
  const profile = page.locator('#profile');
  await profile.focus();
  await page.keyboard.press('PageUp');
  await expect(profile).toHaveAttribute('aria-valuetext', /km · .*m/);
  await expect(page.locator('#hover')).toContainText('km');
  await expect(page.locator('#profile [data-part="profile-cursor"]')).toHaveAttribute('visibility', 'visible');
  await page.keyboard.down('Shift');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.up('Shift');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'selected');
  await selected(page, 'stretch');
  await expect.poll(() => routeOpacity(page)).toBe(0.35);
  await page.keyboard.press('Escape');
  await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-part="stretch-names"]')).toBeVisible();
});

test.describe('touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'a touch screen');

  test('one finger scrubs: heights, no stretch', async ({ page, browserName }) => {
    await openExample(page, 'profile', 'pointer=coarse');
    const f = await fingers(page, browserName);
    await drag(f, await at(page, 0.2), await at(page, 0.5));
    await expect(page.locator('#hover')).toHaveText(/^\u00a0?$/); // the finger lifted: hidden again
    expect((await log(page)).some(([type, km]) => type === 'hover' && typeof km === 'number')).toBe(true);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
    await expect(page.locator('#status')).toContainText('dvěma prsty');
  });

  test('two fingers pick the stretch between them', async ({ page, browserName }) => {
    await openExample(page, 'profile', 'pointer=coarse');
    const f = await fingers(page, browserName);
    await pinch(f, await at(page, 0.3), await at(page, 0.6));
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'selected');
    const [, stretch] = await selected(page, 'stretch');
    const { a, b } = stretch as { a: number; b: number };
    const length = await page.evaluate(() => (window as unknown as { example: { data: { length: number } } }).example.data.length);
    expect(a / length).toBeGreaterThan(0.25);
    expect(b / length).toBeLessThan(0.65);
  });

  test('a tap between two stops picks the stage', async ({ page, browserName }) => {
    await openExample(page, 'profile', 'pointer=coarse');
    const f = await fingers(page, browserName);
    const [first, second] = await stops(page);
    const middle = await at(page, (first! + second!) / 2);
    await f.down({ ...middle, id: 0 });
    await f.up({ ...middle, id: 0 });
    await expect(page.locator('[data-part="stretch-names"]')).toContainText('→');
  });

  test('a vertical swipe scrolls the page and picks nothing', async ({ page, browserName }) => {
    await openExample(page, 'profile', 'pointer=coarse');
    const f = await fingers(page, browserName);
    const p = await at(page, 0.5);
    const prevented = await page.evaluate(() => {
      const w = window as unknown as { __prevented: boolean[] };
      w.__prevented = [];
      document.getElementById('profile')!.addEventListener('touchmove', (e) => setTimeout(() => w.__prevented.push(e.defaultPrevented)), { passive: true });
      return w.__prevented;
    });
    expect(prevented).toEqual([]);
    await drag(f, p, { x: p.x + 3, y: p.y - 80 }, 10);
    const moves = await page.evaluate(() => (window as unknown as { __prevented: boolean[] }).__prevented);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.some(Boolean), 'the page keeps the swipe').toBe(false);
    if (f.real) expect(await page.evaluate(() => scrollY)).toBeGreaterThan(20);
    await expect(page.locator('#status')).toHaveAttribute('data-state', 'empty');
  });

  test('a horizontal drag drifting down stays the profile\'s (the direction lock)', async ({ page, browserName }) => {
    await openExample(page, 'profile', 'pointer=coarse');
    const f = await fingers(page, browserName);
    const p = await at(page, 0.3);
    await page.evaluate(() => {
      const w = window as unknown as { __prevented: boolean[] };
      w.__prevented = [];
      document.getElementById('profile')!.addEventListener('touchmove', (e) => setTimeout(() => w.__prevented.push(e.defaultPrevented)), { passive: true });
    });
    // first clearly sideways, then down more than sideways
    await f.down({ ...p, id: 0 });
    await f.move({ x: p.x + 12, y: p.y + 2, id: 0 });
    for (let i = 1; i <= 6; i++) await f.move({ x: p.x + 12 + i * 3, y: p.y + 2 + i * 12, id: 0 });
    await f.up({ x: p.x + 30, y: p.y + 74, id: 0 });
    const moves = await page.evaluate(() => (window as unknown as { __prevented: boolean[] }).__prevented);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every(Boolean), 'every move kept from the page').toBe(true);
    if (f.real) expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test('the profile speaks the page\'s language: German texts and numbers', async ({ page, isMobile }) => {
  await openExample(page, 'profile', `lang=de${isMobile ? '&pointer=coarse' : ''}`);
  await expect(page.locator('#status')).toContainText(isMobile ? 'zwei Fingern' : 'Ziehen Sie');
  await expect(page.locator('#profile')).toHaveAttribute('aria-label', /^Höhenprofil, \d+–\d+ m ü\. M\.$/);
  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveAttribute('title', 'Vergrößern');
});
