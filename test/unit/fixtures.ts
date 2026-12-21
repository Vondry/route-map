import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import type { RouteData } from '../../src/types.js';

export const ROUTES = ['route-50', 'route-100', 'route-200', 'variant-100A'] as const;

// a path, not a URL: in a happy-dom test the global URL is the DOM's
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const load = (path: string) => JSON.parse(readFileSync(join(FIXTURES, path), 'utf8'));

export const route = (name: string): RouteData => load(`routes/${name}.json`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const golden = (name: string): any => load(`golden/${name}.json`);

/** Deep equality with numbers equal to 9 significant digits (the golden files keep 12). */
export function expectClose(actual: unknown, expected: unknown, path = '$'): void {
  if (typeof expected === 'number') {
    expect(typeof actual, path).toBe('number');
    const scale = Math.max(1, Math.abs(expected));
    expect(Math.abs((actual as number) - expected) / scale, `${path}: ${actual} ≠ ${expected}`).toBeLessThan(1e-9);
    return;
  }
  if (expected === null || typeof expected !== 'object') {
    expect(actual, path).toEqual(expected);
    return;
  }
  if (Array.isArray(expected)) {
    expect(Array.isArray(actual), path).toBe(true);
    expect((actual as unknown[]).length, `${path}.length`).toBe(expected.length);
    expected.forEach((value, i) => expectClose((actual as unknown[])[i], value, `${path}[${i}]`));
    return;
  }
  expect(actual, path).toBeTypeOf('object');
  expect(Object.keys(actual as object).sort(), `${path} keys`).toEqual(Object.keys(expected).sort());
  for (const [key, value] of Object.entries(expected)) expectClose((actual as Record<string, unknown>)[key], value, `${path}.${key}`);
}
