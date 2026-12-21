import { test as base, expect, type Page } from '@playwright/test';
/**
 * Every test runs offline: the dev server serves the examples and test/fixtures (examples/vite.config.ts), any request
 * off it fails the test.
 */
export async function offline(page: Page): Promise<string[]> {
  const external: string[] = [];
  await page.route(/^(?!http:\/\/127\.0\.0\.1:\d+\/).+/, (route) => {
    const url = route.request().url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    external.push(url);
    return route.abort();
  });
  return external;
}

export const test = base.extend<{ external: string[] }>({
  external: [
    async ({ page }, use) => {
      const external = await offline(page);
      await use(external);
      expect(external, 'requests off the test server').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens an example page with the offline fixture style and waits until it says it is ready. */
export async function openExample(page: Page, name: string, query = ''): Promise<void> {
  await page.goto(`/${name}/?style=/style.json${query ? `&${query}` : ''}`);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
}
