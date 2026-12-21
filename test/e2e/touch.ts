import type { CDPSession, Page } from '@playwright/test';

/**
 * Multi-finger gestures, which Playwright has no API for. In Chromium they are real: CDP's Input.dispatchTouchEvent
 * goes through the browser's input pipeline, so its own scrolling, pointercancel and touch-action happen as on a phone.
 * Elsewhere (WebKit) they are dispatched as TouchEvent + PointerEvent sequences on the element: the page's handlers see
 * them as from a finger, but the browser does not scroll.
 */
export type Point = { x: number; y: number };
type Finger = Point & { id: number };

export interface Fingers {
  /** Whether the browser itself handles these touches (scrolls the page). */
  readonly real: boolean;
  down(...fingers: Finger[]): Promise<void>;
  move(...fingers: Finger[]): Promise<void>;
  up(...fingers: Finger[]): Promise<void>;
}

const steps = (from: Point, to: Point, n: number): Point[] =>
  Array.from({ length: n }, (_, i) => ({ x: from.x + ((to.x - from.x) * (i + 1)) / n, y: from.y + ((to.y - from.y) * (i + 1)) / n }));

export async function fingers(page: Page, browserName: string): Promise<Fingers> {
  if (browserName === 'chromium') {
    const cdp: CDPSession = await page.context().newCDPSession(page);
    const active = new Map<number, Finger>();
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd') =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...active.values()].map((f) => ({ x: f.x, y: f.y, id: f.id, radiusX: 4, radiusY: 4, force: 1 })) });
    return {
      real: true,
      async down(...list) { for (const f of list) active.set(f.id, f); await send('touchStart'); },
      async move(...list) { for (const f of list) active.set(f.id, f); await send('touchMove'); },
      async up(...list) { for (const f of list) active.delete(f.id); await send(active.size ? 'touchMove' : 'touchEnd'); },
    };
  }
  const dispatch = (type: string, list: Finger[]) => page.evaluate(([type, list]) => {
    type Active = { x: number; y: number; x0: number; y0: number; target: Element };
    const w = window as unknown as { __touches?: Map<number, Active>; __scrolling?: boolean };
    const active = (w.__touches ??= new Map());
    const phase = type as 'start' | 'move' | 'end';
    if (phase === 'start' && active.size === 0) w.__scrolling = false;
    // as a browser with touch-action: pan-y does: a vertical move the page did not keep scrolls, and cancels the pointers
    const cancel = phase !== 'start' && w.__scrolling;
    for (const f of list) {
      const was = active.get(f.id);
      const target = phase === 'start' ? document.elementFromPoint(f.x, f.y)! : was?.target ?? document.elementFromPoint(f.x, f.y)!;
      if (phase === 'end') active.delete(f.id); else active.set(f.id, { x: f.x, y: f.y, x0: was?.x0 ?? f.x, y0: was?.y0 ?? f.y, target });
      if (cancel && (window as unknown as { __cancelled?: Set<number> }).__cancelled?.has(f.id)) continue;
      const name = cancel ? 'pointercancel' : phase === 'start' ? 'pointerdown' : phase === 'move' ? 'pointermove' : 'pointerup';
      if (cancel) ((window as unknown as { __cancelled?: Set<number> }).__cancelled ??= new Set()).add(f.id);
      const pointer = new PointerEvent(name, {
        pointerId: 100 + f.id, pointerType: 'touch', isPrimary: f.id === 0, clientX: f.x, clientY: f.y, bubbles: true, cancelable: true, button: 0,
      });
      target.dispatchEvent(pointer);
    }
    const first = list[0]!;
    const target = active.get(first.id)?.target ?? document.elementFromPoint(first.x, first.y)!;
    // WebKit has no Touch constructor, but the old document.createTouch / createTouchList (Chromium the other way round)
    const legacy = document as unknown as { createTouch?: (...args: unknown[]) => Touch; createTouchList?: (...touches: Touch[]) => TouchList };
    const old = typeof legacy.createTouch === 'function' && typeof legacy.createTouchList === 'function';
    const touch = (id: number, p: { x: number; y: number; target: Element }): Touch => (old
      ? legacy.createTouch!(window, p.target, id, p.x + scrollX, p.y + scrollY, p.x, p.y)
      : new Touch({ identifier: id, target: p.target, clientX: p.x, clientY: p.y }));
    const asList = (items: Touch[]) => (old ? legacy.createTouchList!(...items) : items) as unknown as Touch[];
    const touches = asList([...active.entries()].map(([id, p]) => touch(id, p)));
    const changed = asList(list.map((f) => touch(f.id, { x: f.x, y: f.y, target })));
    const event = new TouchEvent(phase === 'start' ? 'touchstart' : phase === 'move' ? 'touchmove' : 'touchend', { touches, changedTouches: changed, targetTouches: touches, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    if (phase === 'move' && !event.defaultPrevented && list.length === 1) {
      const f = active.get(list[0]!.id)!;
      if (Math.abs(f.y - f.y0) > 10 && Math.abs(f.y - f.y0) > Math.abs(f.x - f.x0)) w.__scrolling = true;
    }
    if (active.size === 0) (window as unknown as { __cancelled?: Set<number> }).__cancelled?.clear();
    return event.defaultPrevented;
  }, [type, list] as const);
  return {
    real: false,
    async down(...list) { await dispatch('start', list); },
    async move(...list) { await dispatch('move', list); },
    async up(...list) { await dispatch('end', list); },
  };
}

/** One finger from `from` to `to` in `n` moves, lifted at the end. */
export async function drag(f: Fingers, from: Point, to: Point, n = 8): Promise<void> {
  await f.down({ ...from, id: 0 });
  for (const p of steps(from, to, n)) await f.move({ ...p, id: 0 });
  await f.up({ ...to, id: 0 });
}

/** Two fingers down at a and b, a small move each (as fingers do), both lifted. */
export async function pinch(f: Fingers, a: Point, b: Point): Promise<void> {
  await f.down({ ...a, id: 0 });
  await f.down({ ...a, id: 0 }, { ...b, id: 1 });
  await f.move({ x: a.x - 2, y: a.y, id: 0 }, { x: b.x + 2, y: b.y, id: 1 });
  await f.up({ ...a, id: 0 });
  await f.up({ ...b, id: 1 });
}
