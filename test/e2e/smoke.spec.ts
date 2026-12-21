import { test, expect, openExample } from './offline';

test('the vanilla example draws a map in a real browser, offline', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openExample(page, 'vanilla');
  await expect(page.locator('#map canvas.maplibregl-canvas')).toBeVisible();
  expect(errors).toEqual([]);
});
