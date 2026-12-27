// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElevationProfile, type ElevationProfileOptions } from '../../src/profile.js';
import { stretchMeter } from '../../src/geometry/meter.js';
import { fromGpx } from '../../src/input.js';
import cs from '../../src/locales/cs.js';
import type { RouteData } from '../../src/types.js';
import { route } from './fixtures.js';

const data = route('route-100');
const frames = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

function setup(options: Partial<ElevationProfileOptions> = {}, input: RouteData = data) {
  document.body.innerHTML = '<span id="hover"></span><svg id="profile"></svg><span id="status"></span><button id="clear">✕</button>';
  const svg = document.getElementById('profile') as unknown as SVGSVGElement;
  Object.defineProperty(svg, 'clientWidth', { value: 800, configurable: true });
  Object.defineProperty(svg, 'clientHeight', { value: 110, configurable: true });
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 110, right: 800, bottom: 110, x: 0, y: 0, toJSON() {} }) as DOMRect;
  svg.setPointerCapture = () => {};
  const profile = createElevationProfile(svg, input, {
    hover: document.getElementById('hover'),
    status: document.getElementById('status'),
    clearButton: document.getElementById('clear'),
    locale: cs,
    language: 'cs',
    pointer: 'fine',
    ...options,
  })!;
  const select = vi.fn();
  const hover = vi.fn();
  profile.on('select', select);
  profile.on('hover', hover);
  return { svg, profile, select, hover, status: document.getElementById('status')!, clear: document.getElementById('clear')! };
}

const pointer = (svg: Element, type: string, x: number, init: PointerEventInit = {}) =>
  svg.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 50, pointerId: 1, pointerType: 'mouse', button: 0, bubbles: true, ...init }));
const stopsShare = () => data.notes.filter((n) => n.type === 'food').map((n) => (n.km! / data.length) * 800).sort((a, b) => a - b);

afterEach(() => { document.body.innerHTML = ''; });

describe('drawing', () => {
  it('draws the parts, with the classes, and labels the svg in the language', () => {
    const { svg } = setup({ classes: { 'profile-line': 'stroke-2 line', profile: 'my-profile' } });
    expect(svg.querySelectorAll('[data-part="profile-line"]')).toHaveLength(1);
    expect(svg.querySelector('[data-part="profile-line"]')!.getAttribute('class')).toBe('stroke-2 line');
    expect(svg.classList.contains('my-profile')).toBe(true);
    expect(svg.querySelectorAll('[data-part="profile-stop"]')).toHaveLength(2);
    expect(svg.getAttribute('aria-label')).toMatch(/^Výškový profil, \d+–\d+ m n\. m\.$/);
    expect([...svg.querySelectorAll('text')].at(-1)!.textContent).toMatch(/ km$/);
  });

  it('another route on the same svg brings its own label; a label of yours stays', () => {
    document.body.innerHTML = '<svg></svg><svg aria-label="Mine"></svg>';
    const [svg, own] = [...document.querySelectorAll('svg')] as unknown as [SVGSVGElement, SVGSVGElement];
    const show = (on: SVGSVGElement, name: string) => { createElevationProfile(on, route(name), { language: 'en' })!.destroy(); return on.getAttribute('aria-label'); };
    const range = (name: string) => { const e = route(name).profile.map((p) => p[1]); return `Elevation profile, ${Math.round(Math.min(...e))}–${Math.round(Math.max(...e))} m`; };
    expect(show(svg, 'route-50')).toBe(range('route-50'));
    expect(show(svg, 'route-100')).toBe(range('route-100'));
    expect(range('route-50')).not.toBe(range('route-100'));
    svg.setAttribute('aria-label', 'Now mine');
    expect(show(svg, 'route-50')).toBe('Now mine');
    expect(show(own, 'route-50')).toBe('Mine');
  });

  it('nothing to draw in a tiny box, nothing at all without a profile', () => {
    document.body.innerHTML = '<svg></svg>';
    const svg = document.querySelector('svg') as unknown as SVGSVGElement;
    expect(createElevationProfile(svg, { ...data, profile: [[0, 1]] })).toBeNull();
    Object.defineProperty(svg, 'clientWidth', { value: 0 });
    const still = createElevationProfile(svg, data)!;
    expect(svg.children).toHaveLength(0); // 0 × 0
    still.select({ a: 1, b: 2 });
    expect(still.stretch()).toEqual({ a: 1, b: 2 });
    still.clear();
    expect(still.stretch()).toBeNull();
    still.destroy();
  });

  it('a route without a length has no profile', () => {
    document.body.innerHTML = '<svg></svg>';
    expect(createElevationProfile(document.querySelector('svg') as unknown as SVGSVGElement, { ...data, length: 0 })).toBeNull();
    expect(createElevationProfile(document.querySelector('svg') as unknown as SVGSVGElement, { ...data, length: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('the labels along the bottom suit the length of the route', () => {
    const labels = (length: number) => {
      const { svg } = setup({ language: 'en', locale: {} }, { ...data, length, notes: [], profile: [[0, 300], [length, 400]] });
      return [...svg.querySelectorAll('text')].map((el) => el.textContent);
    };
    expect(labels(4.9)).toEqual(['0', '1', '2', '3', '4 km']);
    expect(labels(1.2)).toEqual(['0.0', '0.5', '1.0 km']);
    expect(labels(50)).toEqual(['0', '10', '20', '30', '40', '50 km']);
    expect(labels(200)).toEqual(['0', '50', '100', '150', '200 km']);
    expect(labels(1000).length).toBeLessThan(8);
    for (const broken of [20_001, 200_151, 20_015_114]) expect(labels(broken).length, `${broken} km`).toBeLessThanOrEqual(21);
  });

  it('a colour that is none is not put into the picture', () => {
    const { svg } = setup({}, { ...data, color: 'url(https://outside.test/x)' });
    expect(svg.outerHTML).not.toContain('outside.test');
  });

  it('a caution band on the profile, the caution named in the hover', () => {
    const withCaution = route('route-50');
    const { svg } = setup({}, withCaution);
    expect(svg.querySelectorAll('[data-part="profile-caution"]').length).toBeGreaterThan(0);
    const caution = withCaution.notes.find((n) => n.type === 'caution')!;
    pointer(svg, 'pointermove', ((caution.km! + 0.1) / withCaution.length) * 800);
    expect(document.getElementById('hover')!.textContent).toContain('· Výtluky');
  });

  it('thousands of stops and cautions: one of each at a pixel is drawn, all can be hovered', () => {
    const many = (type: string) => Array.from({ length: 20_000 }, (_, i) => ({ type, km: (data.length * i) / 20_000, title: `${type} ${i}` }));
    const { svg } = setup({}, { ...data, notes: [...many('food'), ...many('caution')] });
    for (const part of ['profile-stop', 'profile-caution']) {
      const drawn = [...svg.querySelectorAll(`[data-part="${part}"]`)].map((el) => Number(el.getAttribute(part === 'profile-stop' ? 'x1' : 'x')));
      expect(drawn.length, part).toBeLessThanOrEqual(801); // the profile is 800 px wide
      expect(drawn.length, part).toBeGreaterThan(200);
      expect(Math.max(...drawn.slice(1).map((x, i) => x - drawn[i]!)), `${part}: no gap`).toBeLessThan(5);
    }
    pointer(svg, 'pointermove', 400);
    expect(document.getElementById('hover')!.textContent).toMatch(/caution \d+/);
  });

  it('is drawn once, and again when its size has changed', () => {
    const observers: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class { constructor(changed: () => void) { observers.push(changed); } observe() {} disconnect() {} });
    const { svg } = setup();
    vi.unstubAllGlobals();
    const line = () => svg.querySelector('[data-part="profile-line"]');
    const first = line();
    observers[0]!(); // the browser calls it for the size the profile has been drawn at
    expect(line()).toBe(first);
    Object.defineProperty(svg, 'clientWidth', { value: 600, configurable: true });
    observers[0]!();
    expect(line()).not.toBe(first);
    expect(line()!.getAttribute('points')).toMatch(/ 600\.0,[\d.]+$/);
  });

  it('markup in a GPX caution is named in the hover as text', () => {
    const payload = '<img src=x onerror="window.__xss=1">Holes';
    const gpx = `<gpx><wpt lat="50" lon="14.01"><name>${payload.replace(/</g, '&lt;')}</name></wpt><trk><trkseg>
      <trkpt lat="50" lon="14"><ele>200</ele></trkpt><trkpt lat="50" lon="14.01"><ele>210</ele></trkpt><trkpt lat="50" lon="14.02"><ele>220</ele></trkpt>
      </trkseg></trk></gpx>`;
    const parsed = fromGpx(gpx, { waypointType: () => 'caution' });
    const caution = parsed.notes[0]!;
    const input = { ...parsed, notes: [{ ...caution, km: caution.km! - 0.2, kmTo: caution.km! + 0.2 }] };
    const { svg } = setup({}, input);
    pointer(svg, 'pointermove', (caution.km! / input.length) * 800);
    expect(document.getElementById('hover')!.textContent).toContain(payload);
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('hover only', () => {
  it('heights without a status line, emitted for the map', () => {
    document.body.innerHTML = '<span id="hover"></span><svg></svg>';
    const svg = document.querySelector('svg') as unknown as SVGSVGElement;
    Object.defineProperty(svg, 'clientWidth', { value: 800 });
    Object.defineProperty(svg, 'clientHeight', { value: 110 });
    svg.getBoundingClientRect = () => ({ left: 0, width: 800 }) as DOMRect;
    const profile = createElevationProfile(svg, data, { hover: document.getElementById('hover'), language: 'en' })!;
    const hover = vi.fn();
    profile.on('hover', hover);
    pointer(svg, 'pointermove', 400);
    expect(document.getElementById('hover')!.textContent).toMatch(/^\d+\.\d km · \d+ m$/);
    pointer(svg, 'pointerdown', 200);
    pointer(svg, 'pointerleave', 0);
    expect(hover).toHaveBeenLastCalledWith(null);
    profile.select({ a: 1, b: 2 });
    profile.clear();
  });
});

describe('a stretch', () => {
  it('the hint first, by the pointer', () => {
    expect(setup().status.textContent).toBe(cs['ElevationProfile.HintMouseStops']);
    expect(setup({ pointer: 'coarse' }).status.textContent).toBe(cs['ElevationProfile.HintTouchStops']);
    const noStops = { ...data, notes: data.notes.filter((n) => n.type !== 'food' && n.type !== 'drink') };
    expect(setup({}, noStops).status.textContent).toBe(cs['ElevationProfile.HintMouse']);
  });

  it('a mouse drag picks it, the map hears at the next frame; its figures in parts', async () => {
    const { svg, select, status, clear } = setup({ attrs: { tooltip: (text, extra) => ({ 'data-tip': text, ...(extra ? { 'data-tip-note': extra.note } : {}) }) } });
    pointer(svg, 'pointerdown', 80);
    pointer(svg, 'pointermove', 82); // under the threshold: still a press
    pointer(svg, 'pointermove', 400);
    await frames();
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ a: expect.any(Number) }), null);
    pointer(svg, 'pointerup', 400);
    await frames();
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ names: null }), 'stretch');
    expect(status.dataset.state).toBe('selected');
    expect(clear.hidden).toBe(false);
    expect(status.querySelector('[data-part="stretch-range"]')!.getAttribute('data-tip')).toBe(cs['ElevationProfile.TipRange']);
    expect(status.querySelector('[data-part="stretch-range"] [data-part="sr-only"]')!.textContent).toContain(cs['ElevationProfile.TipRange']);
    expect(status.querySelectorAll('[data-part="figure"]')).toHaveLength(2);
    expect(status.querySelector('[data-mark="climb"]')!.getAttribute('data-tip-note')).toContain('3,5 %');
    expect(status.querySelector('[data-part="stretch-title"]')).toBeNull();
  });

  it('a drag is measured, drawn and told to the map at most once a frame', async () => {
    const { svg, select, status } = setup();
    const measure = vi.spyOn(svg, 'getBoundingClientRect');
    pointer(svg, 'pointerdown', 80);
    for (let x = 100; x <= 600; x += 50) pointer(svg, 'pointermove', x);
    expect(select).not.toHaveBeenCalled();
    expect(status.dataset.state).toBe('empty'); // not drawn yet: the next frame draws the last one
    await frames();
    expect(select).toHaveBeenCalledTimes(1);
    expect(status.dataset.state).toBe('selected');
    expect(measure.mock.calls.length).toBeLessThanOrEqual(1); // the box measured once for the whole drag
  });

  it('a click between two stops picks the stage, inside it clears; a right click does nothing', async () => {
    const { svg, select, status } = setup();
    const [first, second] = stopsShare();
    const x = (first! + second!) / 2;
    pointer(svg, 'pointerdown', x, { button: 2 });
    expect(status.dataset.state).toBe('empty');
    pointer(svg, 'pointerdown', x);
    pointer(svg, 'pointerup', x);
    await frames();
    expect(status.querySelector('[data-part="stretch-names"]')!.textContent).toMatch(/ → /);
    pointer(svg, 'pointerdown', x);
    pointer(svg, 'pointerup', x);
    expect(status.dataset.state).toBe('empty');
    expect(select).toHaveBeenLastCalledWith(null, 'whole');
    // a drag shorter than ~2 px is a click
    pointer(svg, 'pointerdown', x);
    pointer(svg, 'pointermove', x + 5);
    pointer(svg, 'pointerup', x + 5);
    expect(status.dataset.state).toBe('selected');
  });

  it('two fingers pick the stretch between them; a cancelled pinch restores the one before', async () => {
    const { svg, status, select } = setup();
    const touch = (type: string, id: number, x: number) => pointer(svg, type, x, { pointerId: id, pointerType: 'touch' });
    touch('pointerdown', 1, 200);
    touch('pointerdown', 2, 500);
    touch('pointermove', 2, 520);
    touch('pointermove', 1, 190);
    touch('pointerup', 1, 190);
    touch('pointerup', 2, 520);
    await frames();
    expect(status.dataset.state).toBe('selected');
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ a: expect.any(Number) }), 'stretch');
    const picked = select.mock.lastCall![0];
    touch('pointerdown', 3, 100);
    touch('pointerdown', 4, 700);
    touch('pointercancel', 3, 100);
    touch('pointercancel', 4, 700);
    await frames();
    expect(select.mock.lastCall![0]).toEqual(picked);
    // one finger: a tap
    touch('pointerdown', 5, 10);
    touch('pointerup', 5, 10);
    // one finger moving: a scrub, not a pick
    touch('pointerdown', 6, 10);
    touch('pointermove', 6, 100);
    touch('pointerup', 6, 100);
    pointer(svg, 'pointerup', 0, { pointerId: 99 }); // not a pointer of ours
  });

  it('the climb buttons mark their piece, the clear button and Esc go back step by step', async () => {
    const { svg, status, clear, select, profile } = setup({ dismissTooltip: () => dismissed++ });
    let dismissed = 0;
    profile.select({ a: 0, b: data.length });
    const climb = () => status.querySelector<HTMLElement>('[data-mark="climb"]')!;
    climb().click();
    expect(climb().getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('hover')!.textContent).toMatch(/^↑ \d+ m · Ø \d+,\d %$/);
    expect(svg.querySelectorAll('[data-part="profile-mark-line"]')).toHaveLength(1);
    expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ mark: expect.objectContaining({ kind: 'climb' }) }), 'stretch');
    status.querySelector<HTMLElement>('[data-mark="max"]')!.click();
    expect(climb().getAttribute('aria-pressed')).toBe('false');
    status.querySelector<HTMLElement>('[data-mark="max"]')!.click();
    expect(svg.querySelectorAll('[data-part="profile-mark-line"]')).toHaveLength(0);
    status.querySelector<HTMLElement>('[data-part="stretch"]')!.click(); // not a button
    expect(dismissed).toBe(3);
    climb().click();
    const esc = () => {
      const event = new KeyboardEvent('keydown', { key: 'Escape' });
      Object.defineProperty(event, 'isTrusted', { value: true });
      document.dispatchEvent(event);
    };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // synthetic: ignored
    expect(climb().getAttribute('aria-pressed')).toBe('true');
    esc();
    expect(climb().getAttribute('aria-pressed')).toBe('false');
    esc();
    expect(status.dataset.state).toBe('empty');
    profile.select({ a: 1, b: 20 });
    clear.click();
    expect(status.dataset.state).toBe('empty');
    expect(dismissed).toBe(5);
    profile.select({ a: 1, b: 20 });
    profile.clear();
    expect(status.dataset.state).toBe('empty');
    esc(); // nothing picked
  });

  it('without a stored ascent the figures come from the heights alone; the steepest bit\'s window in its text', () => {
    const { status, profile } = setup({ steepWindow: 0.5 }, { ...data, ascent: 0 });
    profile.select({ a: 5, b: 30, names: ['Ruda', 'Doubravník'] });
    const unscaled = stretchMeter({ ...data, ascent: 0 })!(5, 30);
    expect(status.querySelector('[data-part="figure-value"]')!.textContent).toBe(`↑\u00a0${unscaled.up}\u00a0m`);
    expect(status.querySelector('[data-mark="max"]')!.getAttribute('title')).toContain('sklon na 500 m');
    const point = document.querySelector('[data-part="profile-point"]')!;
    expect(point.getAttribute('stroke')).toBe('var(--rm-surface, #fff)');
  });

  it('the names of a stretch; the clear button gets its name', () => {
    const { status, profile, clear } = setup();
    profile.select({ a: 5, b: 30, names: ['Ruda', 'Doubravník'] });
    expect(status.querySelector('[data-part="stretch-names"]')!.textContent).toBe('Ruda → Doubravník');
    expect(clear.hasAttribute('aria-label')).toBe(false); // it has its text
    document.body.innerHTML = '<span id="h"></span><svg></svg><span id="s"></span><button id="c"></button>';
    createElevationProfile(document.querySelector('svg') as unknown as SVGSVGElement, data, { hover: document.getElementById('h'), status: document.getElementById('s'), clearButton: document.getElementById('c'), language: 'en' });
    expect(document.getElementById('c')!.getAttribute('aria-label')).toBe('Show the whole route');
    // an icon only: named too; one labelled by something else keeps that
    document.body.innerHTML = '<span id="h"></span><svg></svg><span id="s"></span><button id="c"><span aria-hidden="true">✕</span></button><button id="d" aria-labelledby="h"></button>';
    createElevationProfile(document.querySelector('svg') as unknown as SVGSVGElement, data, { hover: document.getElementById('h'), status: document.getElementById('s'), clearButton: document.getElementById('c'), language: 'en' });
    expect(document.getElementById('c')!.getAttribute('aria-label')).toBe('Show the whole route');
    createElevationProfile(document.querySelector('svg') as unknown as SVGSVGElement, data, { hover: document.getElementById('h'), status: document.getElementById('s'), clearButton: document.getElementById('d'), language: 'en' });
    expect(document.getElementById('d')!.hasAttribute('aria-label')).toBe(false);
  });

  it('destroy removes its listeners', () => {
    const { svg, profile, hover } = setup();
    profile.destroy();
    pointer(svg, 'pointermove', 100);
    expect(hover).not.toHaveBeenCalled();
    profile.redraw();
  });
});

describe('the touch direction lock', () => {
  const t = (svg: Element, x: number, y: number, id = 0) => ({ identifier: id, clientX: x, clientY: y, target: svg }) as unknown as Touch;
  const fire = (svg: Element, type: string, touches: Touch[], changed: Touch[], cancelable = true) => {
    const event = new TouchEvent(type, { touches, changedTouches: changed, cancelable, bubbles: true });
    svg.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('a sideways first move keeps the gesture from the page, a vertical one leaves it to the page', () => {
    const { svg } = setup();
    const a = t(svg, 100, 50);
    fire(svg, 'touchstart', [a], [a]);
    expect(fire(svg, 'touchmove', [t(svg, 101, 51)], [t(svg, 101, 51)])).toBe(false); // too small to decide
    expect(fire(svg, 'touchmove', [t(svg, 110, 52)], [t(svg, 110, 52)])).toBe(true);
    expect(fire(svg, 'touchmove', [t(svg, 112, 90)], [t(svg, 112, 90)])).toBe(true); // drifting down: still the profile's
    fire(svg, 'touchend', [], [t(svg, 112, 90)]);

    fire(svg, 'touchstart', [a], [a]);
    expect(fire(svg, 'touchmove', [t(svg, 101, 70)], [t(svg, 101, 70)])).toBe(false);
    expect(fire(svg, 'touchmove', [t(svg, 140, 72)], [t(svg, 140, 72)])).toBe(false); // the page's now
    fire(svg, 'touchcancel', [], [t(svg, 140, 72)]);
  });

  it('two fingers are the profile\'s; a move the browser scrolls already is the page\'s; an unknown finger is ignored', () => {
    const { svg } = setup();
    const [a, b] = [t(svg, 100, 50, 0), t(svg, 300, 50, 1)];
    fire(svg, 'touchstart', [a, b], [a, b]);
    expect(fire(svg, 'touchmove', [a, b], [b])).toBe(true);
    fire(svg, 'touchend', [], [a, b]);
    fire(svg, 'touchstart', [a], [a]);
    expect(fire(svg, 'touchmove', [t(svg, 140, 50)], [t(svg, 140, 50)], false)).toBe(false);
    fire(svg, 'touchend', [], [a]);
    expect(fire(svg, 'touchmove', [t(svg, 140, 50, 7)], [t(svg, 140, 50, 7)])).toBe(false);
  });
});

describe('profile branches', () => {
  it('a mouse drag that ends where it began is a click between stops; a tap outside any stage clears', async () => {
    const { svg, status } = setup();
    const [first, second] = stopsShare();
    const x = (first! + second!) / 2;
    pointer(svg, 'pointerdown', x);
    pointer(svg, 'pointermove', x + 30); // a drag …
    pointer(svg, 'pointermove', x); // … back to where it began: no stretch
    await frames();
    pointer(svg, 'pointerup', x);
    expect(status.querySelector('[data-part="stretch-names"]')).not.toBeNull();
    // a route without stops: a tap is no stage
    const noStops = { ...data, notes: data.notes.filter((n) => n.type !== 'food' && n.type !== 'drink') };
    const other = setup({}, noStops);
    pointer(other.svg, 'pointerdown', 300);
    pointer(other.svg, 'pointerup', 300);
    expect(other.status.dataset.state).toBe('empty');
    // a drag cancelled by the browser picks nothing
    pointer(other.svg, 'pointerdown', 100);
    pointer(other.svg, 'pointermove', 100.5);
    pointer(other.svg, 'pointercancel', 100.5);
    expect(other.status.dataset.state).toBe('empty');
  });
});

describe('keyboard', () => {
  const key = (svg: Element, name: string, init: KeyboardEventInit = {}, type = 'keydown') => {
    const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...init });
    svg.dispatchEvent(event);
    return event;
  };

  it('a slider along the route: the arrows, Page Up / Down, Home and End, within its ends', () => {
    const { svg, hover } = setup();
    expect([svg.getAttribute('role'), svg.getAttribute('tabindex')]).toEqual(['slider', '0']);
    expect(svg.getAttribute('aria-valuemax')).toBe(String(Math.round(data.length * 10) / 10));
    expect(svg.querySelector('desc')!.textContent).toContain('Šipkami');
    expect(key(svg, 'ArrowRight').defaultPrevented).toBe(true);
    expect(hover).toHaveBeenLastCalledWith(data.length / 100);
    expect(svg.getAttribute('aria-valuetext')).toBe(document.getElementById('hover')!.textContent);
    key(svg, 'PageUp');
    expect(hover.mock.lastCall![0]).toBeCloseTo(data.length * 0.11);
    key(svg, 'Home');
    key(svg, 'ArrowLeft');
    expect(hover).toHaveBeenLastCalledWith(0);
    key(svg, 'End');
    key(svg, 'ArrowUp');
    expect(hover).toHaveBeenLastCalledWith(data.length);
    expect(key(svg, 'a').defaultPrevented).toBe(false);
    expect(key(svg, 'ArrowLeft', { ctrlKey: true }).defaultPrevented).toBe(false);
    svg.dispatchEvent(new FocusEvent('blur'));
    expect(hover).toHaveBeenLastCalledWith(null);
  });

  it('Shift and the arrows pick a stretch from where they were; the map frames it once Shift is up', async () => {
    const { svg, profile, select } = setup();
    const step = data.length / 100;
    key(svg, 'PageUp');
    for (let i = 0; i < 3; i++) key(svg, 'ArrowRight', { shiftKey: true });
    expect(profile.stretch()!.a).toBeCloseTo(step * 10);
    expect(profile.stretch()!.b).toBeCloseTo(step * 13);
    await frames();
    expect(select.mock.lastCall![1]).toBeNull();
    key(svg, 'Shift', {}, 'keyup');
    await frames();
    expect(select.mock.lastCall![1]).toBe('stretch');
    key(svg, 'ArrowLeft', { shiftKey: true }); // goes on with the same stretch
    expect(profile.stretch()!.a).toBeCloseTo(step * 10);
    expect(profile.stretch()!.b).toBeCloseTo(step * 12);
    key(svg, 'ArrowRight'); // without Shift the stretch stays, the next one starts here
    expect(profile.stretch()!.b).toBeCloseTo(step * 12);
    key(svg, 'ArrowRight', { shiftKey: true });
    expect(profile.stretch()!.a).toBeCloseTo(step * 13);
  });

  it('Enter picks the stretch between two stops, inside it clears', () => {
    const { svg, profile } = setup();
    key(svg, 'ArrowRight');
    key(svg, 'Enter');
    expect(profile.stretch()!.a).toBe(0);
    expect(profile.stretch()!.names).toBeTruthy();
    key(svg, 'Enter', { repeat: true });
    expect(profile.stretch()).not.toBeNull();
    key(svg, ' ');
    expect(profile.stretch()).toBeNull();
  });

  it('your own role and tabindex stay', () => {
    document.body.innerHTML = '<span id="hover"></span><svg role="img" tabindex="-1"></svg>';
    const svg = document.querySelector('svg') as unknown as SVGSVGElement;
    createElevationProfile(svg, data, { hover: document.getElementById('hover') });
    expect([svg.getAttribute('role'), svg.getAttribute('tabindex'), svg.hasAttribute('aria-valuenow')]).toEqual(['img', '-1', false]);
  });
});
