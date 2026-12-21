import { describe, expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };

describe('package', () => {
  it('keeps MapLibre a peer: never bundled, never a dependency', () => {
    expect(pkg.peerDependencies['maplibre-gl']).toBe('>=5 <7');
    expect((pkg as { dependencies?: object }).dependencies).toBeUndefined();
  });
});
