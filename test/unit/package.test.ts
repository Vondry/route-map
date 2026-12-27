import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };

describe('package', () => {
  it('keeps MapLibre a peer: never bundled, never a dependency', () => {
    expect(Object.keys(pkg.peerDependencies)).toEqual(['maplibre-gl']);
    expect((pkg as { dependencies?: object }).dependencies).toBeUndefined();
  });

  it('takes MapLibre 5 and 6, from the first versions without the script injection by a credit (GHSA-jrc7-96c5-q579)', () => {
    expect(pkg.peerDependencies['maplibre-gl']).toBe('^5.24.1 || ^6.4.1');
    expect(readFileSync(join(import.meta.dirname, '../../docs/stability.md'), 'utf8')).toMatch(/\| MapLibre GL JS \| .*5\.24\.1.*6\.4\.1/);
  });

  it('the docs name the first versions of xmldom that no crafted file slows down', () => {
    const docs = readFileSync(join(import.meta.dirname, '../../docs/route-data.md'), 'utf8');
    expect(docs).toMatch(/from '@xmldom\/xmldom'; \/\/ .*0\.8\.15.*0\.9\.12/);
  });
});
