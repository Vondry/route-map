// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { mountRouteMap, profileIn } from '../../src/mount.js';
import { FakeLibMap, fakeFullLib, layout } from './fake-map.js';
import { route } from './fixtures.js';

describe('mountRouteMap', () => {
  it('one call: the map shows the route, the profile is made in its box', () => {
    const container = document.createElement('div');
    layout(container, 0, 0, 600, 400);
    const box = document.createElement('div');
    document.body.append(container, box);
    const rm = mountRouteMap(container, { lib: fakeFullLib, data: route('route-50'), profile: box, classes: { 'profile-status': 'status' } });
    expect(rm.data!.length).toBeCloseTo(47.5, 0);
    expect(box.querySelector('svg')).not.toBeNull();
    expect(box.querySelector('[data-part="profile-status"]')!.className).toBe('status');
    expect(box.querySelector<HTMLButtonElement>('[data-part="profile-clear"]')!.hidden).toBe(true);
    expect(FakeLibMap.instances.length).toBeGreaterThan(0);
  });

  it('your own profile elements, or none', () => {
    const container = document.createElement('div');
    const box = document.createElement('div');
    const own = profileIn(box);
    expect(own.svg.style.touchAction).toBe('pan-y');
    mountRouteMap(container, { lib: fakeFullLib, data: route('route-50'), profile: own });
    mountRouteMap(document.createElement('div'), { lib: fakeFullLib, data: route('route-50') });
  });
});

it('one call has no promise to catch: why the map cannot be shown is logged', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const error = new Error('no WebGL');
  mountRouteMap(document.createElement('div'), { lib: { ...fakeFullLib, Map: function () { throw error; } } as unknown as typeof fakeFullLib, data: route('route-50') });
  await Promise.resolve();
  await Promise.resolve();
  expect(log).toHaveBeenCalledWith(error);
  log.mockRestore();
});
