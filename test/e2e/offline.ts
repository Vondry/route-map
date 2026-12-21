import { test as base, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';

const FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));
const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.pbf': 'application/x-protobuf',
  '.png': 'image/png',
};

/**
 * Every test runs offline: /__fixtures__/… is answered from test/fixtures, any request off the dev server fails the test.
 */
export async function offline(page: Page): Promise<string[]> {
  const external: string[] = [];
  // matched on the path: a page's query (?style=/__fixtures__/…) must not route the page itself
  await page.route((url) => url.pathname.startsWith('/__fixtures__/'), async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/__fixtures__\//, ''));
    const file = normalize(join(FIXTURES, path));
    if (!file.startsWith(FIXTURES)) return route.abort();
    try {
      await route.fulfill({ body: await readFile(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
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
  await page.goto(`/${name}/?style=/__fixtures__/style.json${query ? `&${query}` : ''}`);
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
}
