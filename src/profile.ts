import { DEFAULT_CLIMB_RULE, type ClimbRule } from './geometry/climb.js';
import { stretchMeter } from './geometry/meter.js';
import { indexAt } from './geometry/line.js';
import { cssColor } from './color.js';
import { heightScale, PROFILE_BOTTOM, PROFILE_TOP } from './height-scale.js';
import { h, s, spokenText, srOnly, type Classes } from './dom.js';
import { emitter, type Listener } from './events.js';
import { createTranslator, noteTitle as titleOf, type Translator, type TranslatorOptions } from './i18n.js';
import { noteTypesOf, type NoteTypes } from './notes.js';
import type { RouteData, RouteNote, Stretch } from './types.js';

/**
 * The elevation profile of a route, drawn in an <svg> you place: the heights, the dangerous stretches as bands, the
 * refreshment stops as dotted lines, km along the bottom.
 *
 * With `hover` (an element for its text) a pointer over it shows the km and height there and emits 'hover' (move a dot on
 * the map with it). With `status` and `clearButton` as well a stretch can be picked: dragging with the mouse, two
 * fingers on a touch screen, or a click / tap between two stops; a click inside the stretch, the clear button or Esc
 * drops it. `status` then names the stretch and gives its length, climbing, descent, longest climb and steepest
 * gradient — each with an explanation (`attrs.tooltip`). The longest climb and the steepest bit are buttons that mark
 * that piece; another click or Esc returns to the stretch. Without `hover` the profile is a still picture (a print).
 *
 * Keyboard: with `hover` the profile is a slider in the Tab order. The arrow keys (Page Up / Down, Home, End) move along
 * the route, with Shift they pick a stretch from where they were, Enter is a click there, Esc drops the stretch.
 *
 * Touch: one finger shows the heights, two fingers pick a stretch, a vertical swipe scrolls the page (give the svg
 * `touch-action: pan-y`). The first clear move of a touch decides for the whole gesture, so a horizontal drag drifting
 * down is not taken over by the page's scroll (iOS Safari).
 */
export interface ElevationProfileOptions extends TranslatorOptions {
  /** The text line for the pointer's km and height. */
  hover?: HTMLElement | null;
  /** The stretch's figures (or the hint how to pick one). */
  status?: HTMLElement | null;
  /** Drops the stretch; hidden while there is none. */
  clearButton?: HTMLElement | null;
  /** The texts and numbers: a translator, or `locale` / `language` / `format` to make one. */
  translator?: Translator;
  /** The marked climb's colour on the profile. */
  climbColor?: string;
  climb?: ClimbRule;
  /** Km over which the steepest gradient of a stretch is measured (default 0.2). */
  steepWindow?: number;
  /** Which note types are stops (dotted lines; a stretch between two can be tapped), cautions (bands), the start. */
  noteTypes?: NoteTypes;
  classes?: Classes;
  attrs?: {
    /** Attributes for an explanation (default: title). `extra` comes with the climb buttons: their figures and a note. */
    tooltip?: (text: string, extra?: { rows: [string, string][]; note: string }) => Record<string, string>;
  };
  /** After a click on the clear button or a climb button: close your tooltip if it would cover the map. */
  dismissTooltip?: (event: Event) => void;
  /** Which hint to show; default: the device's primary pointer. */
  pointer?: 'fine' | 'coarse';
}

export interface ElevationProfileEvents extends Record<string, unknown[]> {
  /** Km under the pointer, or null when it left. */
  hover: [km: number | null];
  /** The stretch changed: 'stretch' at the end of a gesture or a mark (frame it), 'whole' when cleared, null while drawing. */
  select: [stretch: Stretch | null, fit: 'stretch' | 'whole' | null];
}

export interface ElevationProfile {
  on<K extends keyof ElevationProfileEvents>(type: K, listener: Listener<ElevationProfileEvents[K]>): () => void;
  /** The stretch picked, or null. */
  stretch(): Stretch | null;
  /** Picks a stretch (or none) from your code; `fit` is passed on to 'select'. */
  select(stretch: Stretch | null, fit?: 'stretch' | 'whole' | null): void;
  /** Drops the stretch without moving the map (no 'select'). */
  clear(): void;
  /** Draws again (the size is followed by itself). */
  redraw(): void;
  destroy(): void;
}

type Profile = [number, number][];

/** A figure never breaks inside: its spaces are no-break spaces. */
const nbsp = (text: string) => text.replace(/ /g, '\u00a0');

/** Of the notes drawn at the same pixels the first: a visitor's file may have any number, and only so many can be seen. */
function seen(notes: RouteNote[], pixels: (n: RouteNote) => number[]): RouteNote[] {
  const taken = new Set<string>();
  return notes.filter((n) => {
    const place = pixels(n).map(Math.round).join();
    return !taken.has(place) && taken.add(place);
  });
}

const LOCK_PX = 4; // under the browsers' own scroll threshold (~8–10 px): the direction is decided before any scroll
const SURFACE = 'var(--rm-surface, #fff)';
/** Km between the labels along the bottom, for a route longer than this. */
const AXIS_STEPS = [[3000, 1000], [1500, 500], [600, 200], [300, 100], [120, 50], [60, 20], [25, 10], [10, 5], [5, 2], [2, 1], [1, 0.5], [0.5, 0.2]] as const;

/** Px: a dangerous stretch is drawn at least this wide. */
const CAUTION_PX = 4;
/** Ms: while the figures of a dragged stretch take longer than this, they follow it every FOLLOW_MS only. */
const SLOW_MS = 4;
const FOLLOW_MS = 100;

/** The labels given to svgs by the library. */
const given = new WeakMap<SVGSVGElement, string>();

/** A stretch from your code with its ends in order and on the route; null when nothing of the route is in it. */
export function onRoute(stretch: Stretch | null, length: number): Stretch | null {
  if (!stretch) return null;
  const { a, b, names } = stretch;
  const [from, to] = [Math.min(a, b), Math.max(a, b)].map((k) => Math.max(0, Math.min(length, k))) as [number, number];
  if (!(to > from)) return null; // (nor on NaN)
  if (from === a && to === b) return stretch;
  return { ...stretch, a: from, b: to, ...(names && a > b ? { names: [names[1], names[0]] } : {}) };
}

/** Takes the last route's profile out of its elements: the next one has no heights. */
function empty(svg: SVGSVGElement, { hover, status, clearButton }: Pick<ElevationProfileOptions, 'hover' | 'status' | 'clearButton'>): void {
  if (svg.getAttribute('data-part') !== 'profile') return; // nothing of ours in it
  svg.replaceChildren();
  if (svg.getAttribute('aria-label') === given.get(svg)) svg.removeAttribute('aria-label');
  for (const name of ['data-rm', 'data-part', 'role', 'tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) svg.removeAttribute(name);
  if (hover) hover.textContent = '\u00a0';
  status?.replaceChildren();
  status?.removeAttribute('data-state');
  if (clearButton) clearButton.hidden = true;
}

export function createElevationProfile(svg: SVGSVGElement, data: RouteData, options: ElevationProfileOptions = {}): ElevationProfile | null {
  const P: Profile = data.profile;
  if (!P || P.length < 2 || !(data.length > 0) || !Number.isFinite(data.length)) { empty(svg, options); return null; }
  const tr = options.translator ?? createTranslator(options);
  const { t } = tr;
  const km = (k: number) => tr.number(k, 1);
  const classes = options.classes;
  type Tooltip = NonNullable<NonNullable<ElevationProfileOptions['attrs']>['tooltip']>;
  const tooltip: Tooltip = options.attrs?.tooltip
    ?? ((text, extra) => ({ title: extra ? [text, ...extra.rows.map(([l, v]) => `${l}: ${v}`), extra.note].join('\n') : text }));
  const types = noteTypesOf(options.noteTypes);
  const climbColor = options.climbColor ?? 'var(--rm-climb, #1b1f1a)';
  const noteTitle = (n: RouteNote) => titleOf(tr, n);
  const color = cssColor(data.color);
  const events = emitter<ElevationProfileEvents>();
  const total = data.length;
  const heights = heightScale(P);
  const cautions = data.notes.filter((n) => types.cautions.includes(n.type) && n.km != null);
  const food = data.notes.filter((n) => types.stops.includes(n.type) && n.km != null);
  let selection: Stretch | null = null;
  let frame = 0; // the next frame's work: the map told of the stretch, a stretch being dragged drawn
  let late: ReturnType<typeof setTimeout> | undefined; // the figures of a dragged stretch, when they come after it
  let box: DOMRect | null = null; // the svg's box, measured once until it moves or changes size
  let scale: { x(k: number): number; y(v: number): number; W: number; top: number; bottom: number } | null = null;

  svg.setAttribute('data-rm', '');
  svg.setAttribute('data-part', 'profile');
  // your own label stays; one given here for another route is replaced
  if (!svg.hasAttribute('aria-label') || svg.getAttribute('aria-label') === given.get(svg)) {
    const label = t('ElevationProfile.Label', { min: tr.number(Math.round(heights.min)), max: tr.number(Math.round(heights.max)) });
    svg.setAttribute('aria-label', label);
    given.set(svg, label);
  }
  if (!svg.hasAttribute('role')) svg.setAttribute('role', options.hover ? 'slider' : 'img');
  if (options.hover && !svg.hasAttribute('tabindex')) svg.setAttribute('tabindex', '0');
  const slider = svg.getAttribute('role') === 'slider';
  const picks = Boolean(options.hover && options.status && options.clearButton);
  classes?.profile?.split(/\s+/).filter(Boolean).forEach((c) => svg.classList.add(c));

  const eleAt = (k: number) => {
    const i = Math.min(indexAt(P, k, 0), P.length - 2);
    const a = P[i]!;
    const b = P[i + 1] ?? a;
    const span = b[0] - a[0];
    return a[1] + (b[1] - a[1]) * (span > 0 ? (k - a[0]) / span : 0);
  };

  let selectionGroup: SVGElement | null = null;
  let cursor: SVGElement | null = null;
  let point: SVGElement | null = null;

  const drawSelection = () => {
    if (!selectionGroup || !scale) return;
    selectionGroup.replaceChildren();
    if (!selection) return;
    const { W, top, bottom, x, y } = scale;
    const xa = x(selection.a);
    const xb = x(selection.b);
    const shade = (from: number, width: number) => s('rect', 'profile-shade', classes, { x: from, y: top, width: Math.max(0, width), height: bottom - top, fill: SURFACE, opacity: 0.72 });
    const edge = (at: number) => s('line', 'profile-edge', classes, { x1: at, x2: at, y1: top, y2: bottom, stroke: color, 'stroke-width': 1.5 });
    selectionGroup.append(shade(0, xa), shade(xb, W - xb), edge(xa), edge(xb));
    if (selection.mark) {
      // the marked piece in the climb's colour, at least 3 px (200 m of 200 km is less)
      const { a, b } = selection.mark;
      const w = Math.max(3, x(b) - x(a));
      const x0 = (x(a) + x(b) - w) / 2;
      const pts = [[a, eleAt(a)], ...P.filter((p) => p[0] > a && p[0] < b), [b, eleAt(b)]].map((p) => `${x(p[0]!).toFixed(1)},${y(p[1]!).toFixed(1)}`).join(' ');
      selectionGroup.append(
        s('rect', 'profile-mark', classes, { x: x0, y: top, width: w, height: bottom - top, fill: climbColor, opacity: 0.18 }),
        s('polyline', 'profile-mark-line', classes, { points: pts, fill: 'none', stroke: climbColor, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      );
    }
  };

  let drawn: [width: number, height: number] | null = null;
  const draw = () => {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    const pb = PROFILE_BOTTOM;
    const pt = PROFILE_TOP;
    if (W < 50 || H < 50) return;
    drawn = [W, H];
    const x = (k: number) => (k / total) * W;
    const y = (v: number) => heights.y(v, H);
    const pts = P.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
    // (a recording of over 20,000 km is broken: a power of ten that gives at most 20 labels)
    const step = total > 20_000 ? 10 ** Math.ceil(Math.log10(total / 20)) : AXIS_STEPS.find(([over]) => total > over)?.[1] ?? 0.1;
    const nodes: SVGElement[] = [];
    if (picks) { // how to use it by keyboard, read by screen readers after the name
      const help = s('desc', null, undefined);
      help.textContent = t('ElevationProfile.Keyboard');
      nodes.push(help);
    }
    const bandWidth = (n: RouteNote) => Math.max(CAUTION_PX, x(n.kmTo ?? n.km!) - x(n.km!));
    for (const n of seen(cautions, (c) => [x(c.km!), bandWidth(c)])) {
      nodes.push(s('rect', 'profile-caution', classes, { x: x(n.km!), y: pt, width: bandWidth(n), height: H - pb - pt, fill: 'var(--rm-caution, #ffce00)', opacity: 0.65 }));
    }
    nodes.push(
      s('polygon', 'profile-area', classes, { points: `0,${H - pb} ${pts} ${W},${H - pb}`, fill: color, opacity: 0.18 }),
      s('polyline', 'profile-line', classes, { points: pts, fill: 'none', stroke: color, 'stroke-width': 2 }),
    );
    for (const n of seen(food, (stop) => [x(stop.km!)])) {
      nodes.push(s('line', 'profile-stop', classes, { x1: x(n.km!), x2: x(n.km!), y1: pt, y2: H - pb, stroke: 'var(--rm-ink, #1b1f1a)', 'stroke-dasharray': '2 3' }));
    }
    selectionGroup = s('g', 'profile-selection', classes);
    nodes.push(selectionGroup, s('line', 'profile-axis', classes, { x1: 0, x2: W, y1: H - pb, y2: H - pb, stroke: 'var(--rm-stroke, #d5d8d2)' }));
    for (let i = 0; i * step <= total; i++) {
      const k = i * step;
      const label = s('text', 'profile-axis', classes, { x: Math.min(W - 34, x(k) + 2), y: H - 3, 'font-size': 11, fill: 'var(--rm-ink-2, #555)' });
      label.textContent = t((i + 1) * step > total ? 'ElevationProfile.AxisLast' : 'ElevationProfile.Axis', { km: tr.number(k, step < 1 ? 1 : 0) });
      nodes.push(label);
    }
    cursor = s('line', 'profile-cursor', classes, { y1: pt, y2: H - pb, stroke: 'var(--rm-ink, #1b1f1a)', visibility: 'hidden' });
    point = s('circle', 'profile-point', classes, { r: 4, fill: color, stroke: SURFACE, 'stroke-width': 2, visibility: 'hidden' });
    nodes.push(cursor, point);
    svg.replaceChildren(...nodes);
    scale = { x, y, W, top: pt, bottom: H - pb };
    box = null;
    drawSelection();
  };
  draw();
  // (called for the size it has now, too)
  const resize = new ResizeObserver(() => { if (svg.clientWidth !== drawn?.[0] || svg.clientHeight !== drawn[1]) draw(); });
  resize.observe(svg);

  const abort = new AbortController();
  const sig = { signal: abort.signal };
  const hover = options.hover ?? null;
  const status = options.status ?? null;
  const clearButton = options.clearButton ?? null;
  const base = {
    on: events.on,
    stretch: () => selection,
    redraw: draw,
    // from your code, on a profile where none can be picked by hand
    select(next: Stretch | null, fit: 'stretch' | 'whole' | null = null) {
      selection = onRoute(next, total);
      drawSelection();
      events.emit('select', selection, fit);
    },
    clear() { selection = null; drawSelection(); },
    destroy() { cancelAnimationFrame(frame); clearTimeout(late); resize.disconnect(); abort.abort(); events.clear(); },
  };
  if (!hover) return base;

  // measured once, not on every move of the pointer (which would force a layout after each move's changes)
  addEventListener('scroll', () => { box = null; }, { passive: true, capture: true, signal: abort.signal });
  svg.addEventListener('pointerenter', () => { box = null; }, { signal: abort.signal }); // a new visit: measured anew
  const kmAt = (clientX: number) => {
    const r = (box ??= svg.getBoundingClientRect());
    return Math.max(0, Math.min(total, ((clientX - r.left) / r.width) * total));
  };
  let at = 0; // km shown last: the keyboard goes on from there
  const say = (k: number, text: string) => {
    if (!slider) return;
    svg.setAttribute('aria-valuenow', String(Math.round(k * 10) / 10));
    svg.setAttribute('aria-valuetext', text);
  };
  const showAt = (k: number) => {
    at = k;
    const v = eleAt(k);
    if (scale && cursor && point) {
      cursor.setAttribute('x1', String(scale.x(k)));
      cursor.setAttribute('x2', String(scale.x(k)));
      cursor.setAttribute('visibility', 'visible');
      point.setAttribute('cx', String(scale.x(k)));
      point.setAttribute('cy', String(scale.y(v)));
      point.setAttribute('visibility', 'visible');
    }
    // under the pointer is what is drawn there: a caution at one place has its few pixels
    const least = scale ? (CAUTION_PX / scale.W) * total : 0;
    const n = cautions.find((c) => k >= c.km! && k <= Math.max(c.kmTo ?? c.km!, c.km! + least));
    const params = { km: km(k), ele: tr.number(Math.round(v)) };
    hover.textContent = n ? t('ElevationProfile.HoverNote', { ...params, note: noteTitle(n) }) : t('ElevationProfile.Hover', params);
    say(k, hover.textContent);
    events.emit('hover', k);
  };
  const show = (clientX: number) => showAt(kmAt(clientX));
  // without the pointer: the figures of the piece marked on the map, if any
  const idle = () => { hover.textContent = selection?.mark?.text ?? '\u00a0'; };
  const hide = () => {
    idle();
    cursor?.setAttribute('visibility', 'hidden');
    point?.setAttribute('visibility', 'hidden');
    events.emit('hover', null);
  };

  if (slider) {
    svg.setAttribute('aria-valuemin', '0');
    svg.setAttribute('aria-valuemax', String(Math.round(total * 10) / 10));
    say(0, t('ElevationProfile.Hover', { km: km(0), ele: tr.number(Math.round(eleAt(0))) }));
  }
  /** Moves along the route by a key of a slider; false for any other key. */
  const move = (e: KeyboardEvent): boolean => {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const step = total / 100;
    const to: Record<string, number> = {
      ArrowRight: at + step, ArrowUp: at + step, ArrowLeft: at - step, ArrowDown: at - step,
      PageUp: at + 10 * step, PageDown: at - 10 * step, Home: 0, End: total,
    };
    const k = to[e.key];
    if (k === undefined) return false;
    e.preventDefault(); // the page would scroll
    showAt(Math.max(0, Math.min(total, k)));
    return true;
  };
  // (focused by a click or a tap: the pointer has shown its own place)
  svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) showAt(at); }, { signal: abort.signal });
  svg.addEventListener('blur', hide, { signal: abort.signal });

  // the touch direction lock: null (undecided) | 'profile' | 'page'
  let touchLock: 'profile' | 'page' | null = null;
  const touchFrom = new Map<number, [number, number]>();
  svg.addEventListener('touchstart', (e) => {
    if (e.touches.length === e.changedTouches.length) { touchLock = null; touchFrom.clear(); } // a new gesture
    for (const touch of e.changedTouches) touchFrom.set(touch.identifier, [touch.clientX, touch.clientY]);
  }, { passive: true, ...sig });
  svg.addEventListener('touchmove', (e) => {
    if (!touchLock) {
      if (!e.cancelable) touchLock = 'page'; // the browser scrolls already
      else if (e.touches.length >= 2) touchLock = 'profile';
      else {
        const touch = e.touches[0]!;
        const from = touchFrom.get(touch.identifier);
        if (!from) return;
        const dx = Math.abs(touch.clientX - from[0]);
        const dy = Math.abs(touch.clientY - from[1]);
        if (Math.max(dx, dy) < LOCK_PX) return;
        touchLock = dx >= dy ? 'profile' : 'page';
      }
    }
    if (touchLock === 'profile' && e.cancelable) e.preventDefault();
  }, { passive: false, ...sig });
  const touchDone = (e: TouchEvent) => {
    for (const touch of e.changedTouches) touchFrom.delete(touch.identifier);
    if (e.touches.length === 0) touchLock = null;
  };
  svg.addEventListener('touchend', touchDone, sig);
  svg.addEventListener('touchcancel', touchDone, sig);

  const steepWindow = options.steepWindow ?? 0.2;
  const meter = status && clearButton ? stretchMeter(data, { climb: options.climb ?? DEFAULT_CLIMB_RULE, steepWindow }) : null;
  if (!meter || !status || !clearButton) {
    svg.addEventListener('pointermove', (e) => show(e.clientX), sig);
    svg.addEventListener('pointerdown', (e) => show(e.clientX), sig);
    svg.addEventListener('pointerleave', hide, sig);
    svg.addEventListener('keydown', move, sig);
    return base;
  }

  // the stretches between the stops: start → stop → … → finish, named after the places
  const place = (n: RouteNote | undefined) => (n?.place || '').split(',')[0]!.trim() || (n ? noteTitle(n) : '');
  const startName = place(data.notes.find((n) => n.type === types.start));
  const stops = [...food].sort((p, q) => p.km! - q.km!).filter((n, i, all) => n.km! > 0.05 && n.km! < total - 0.05 && (i === 0 || n.km! - all[i - 1]!.km! > 0.05));
  const stages: Stretch[] = [];
  if (stops.length) {
    const ends = [{ km: 0, name: startName }, ...stops.map((n) => ({ km: n.km!, name: place(n) })), { km: total, name: startName }];
    for (let i = 0; i + 1 < ends.length; i++) {
      const from = ends[i]!;
      const to = ends[i + 1]!;
      stages.push({ a: from.km, b: to.km, names: from.name && to.name ? [from.name, to.name] : null });
    }
  }

  const coarse = (options.pointer ?? (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine')) === 'coarse';
  const hint = t(`ElevationProfile.Hint${coarse ? 'Touch' : 'Mouse'}${stages.length ? 'Stops' : ''}`);
  const rule = options.climb ?? DEFAULT_CLIMB_RULE;

  // an explained piece: the tooltip's attributes, and the same text for screen readers
  const explained = (part: 'stretch-title' | 'stretch-range' | 'stretch-length' | 'figure', tip: string, ...children: (Node | string)[]) =>
    h('span', part, classes, tooltip(tip), ...children, srOnly(` – ${tip}`, classes));
  const figure = (tip: string, value: string, label: string) =>
    explained('figure', tip, h('span', 'figure-value', classes, {}, value), h('span', 'figure-label', classes, { 'aria-hidden': 'true' }, label));
  const climbButton = (kind: string, tip: { title: string; rows: [string, string][]; note: string }, value: (Node | string)[], label: string) => {
    const spoken = t('ElevationProfile.Spoken', { title: tip.title, rows: tip.rows.map(([l, v]) => `${l} ${v}`).join(', '), note: tip.note });
    return h('button', 'climb-button', classes, { type: 'button', 'data-mark': kind, 'aria-pressed': String(selection?.mark?.kind === kind), ...tooltip(tip.title, { rows: tip.rows, note: tip.note }) },
      h('span', 'climb-value', classes, {}, ...value),
      h('span', 'figure-label', classes, { 'aria-hidden': 'true' }, label),
      srOnly(` – ${spoken}`, classes));
  };
  const separator = () => h('span', 'separator', classes, {}, ' · ');
  let marks: Record<string, { a: number; b: number; text: string }> = {};

  const render = () => {
    drawSelection();
    idle();
    clearButton.hidden = !selection;
    status.setAttribute('data-state', selection ? 'selected' : 'empty');
    if (!selection) { status.textContent = hint; return; }
    const { a, b, names } = selection;
    const m = meter(a, b);
    const heading = h('span', 'stretch', classes);
    if (names) {
      heading.append(
        explained('stretch-title', t('ElevationProfile.TipStretch'), h('b', 'stretch-names', classes, {}, t('ElevationProfile.Stretch', { from: names[0], to: names[1] }))),
        separator(),
      );
    }
    heading.append(
      explained('stretch-range', t('ElevationProfile.TipRange'), t('ElevationProfile.Range', { from: km(a), to: km(b) }).replace(/ (?=km$)/, '\u00a0')),
      ' · ',
      explained('stretch-length', t('ElevationProfile.TipLength'),
        h('span', 'stretch-length-label', classes, { 'aria-hidden': 'true' }, `${t('ElevationProfile.LabelLength')} `),
        h('b', 'stretch-length-value', classes, {}, t('ElevationProfile.Length', { km: km(m.len) }).replace(/ (?=km$)/, '\u00a0'))),
    );
    const figures: HTMLElement[] = [];
    marks = {};
    // the figures come from the line's heights (the meter needs them); a stored `ascent` only scales the climbing
    figures.push(figure(t('ElevationProfile.TipAscent'), nbsp(t('ElevationProfile.Ascent', { m: tr.number(m.up) })), t('ElevationProfile.LabelAscent')));
    figures.push(figure(t('ElevationProfile.TipDescent'), nbsp(t('ElevationProfile.Descent', { m: tr.number(m.down) })), t('ElevationProfile.LabelDescent')));
    if (m.climb) {
      const c = m.climb;
      marks.climb = { a: c.from, b: c.to, text: t('ElevationProfile.ClimbStatus', { gain: tr.number(Math.round(c.gain)), avg: tr.number(c.avg, 1) }) };
      figures.push(climbButton('climb', {
        title: t('ElevationProfile.TipClimb'),
        rows: [
          [t('ElevationProfile.LabelLength'), t('ElevationProfile.Length', { km: km(c.len) })],
          [t('ElevationProfile.TipGain'), `${tr.number(Math.round(c.gain))} m`],
          [t('ElevationProfile.TipAverage'), `${tr.number(c.avg, 1)} %`],
          [t('ElevationProfile.TipWhere'), t('ElevationProfile.Range', { from: km(c.from), to: km(c.to) })],
        ],
        note: `${t('ElevationProfile.ClimbRule', { min: tr.number(rule.minGrade, 1) })} ${t('ElevationProfile.ShowOnMap')}`,
      }, [h('span', 'climb-inline-label', classes, { 'aria-hidden': 'true' }, `${t('ElevationProfile.LabelClimb')}\u00a0`), t('ElevationProfile.ClimbValue', { km: km(c.len) }).replace(/ (?=km$)/, '\u00a0')], t('ElevationProfile.LabelClimb')));
    }
    if (m.max !== null && m.max >= 1 && m.maxFrom !== null && m.maxTo !== null) {
      const grade = tr.number(m.max, 0);
      marks.max = { a: m.maxFrom, b: m.maxTo, text: t('ElevationProfile.SteepStatus', { km: km((m.maxFrom + m.maxTo) / 2), grade }) };
      figures.push(climbButton('max', {
        title: t('ElevationProfile.TipSteepest'),
        rows: [
          [t('ElevationProfile.TipGrade', { window: tr.number(Math.round(steepWindow * 1000)) }), `${grade} %`],
          [t('ElevationProfile.TipWhere'), t('ElevationProfile.Range', { from: km(m.maxFrom), to: km(m.maxTo) })],
        ],
        note: t('ElevationProfile.ShowOnMap'),
      }, [nbsp(t('ElevationProfile.SteepValue', { grade }))], t('ElevationProfile.LabelMax')));
    }
    const children: Node[] = [heading];
    if (figures.length) {
      const group = h('span', 'figures', classes);
      figures.forEach((f, i) => { if (i) group.append(separator()); group.append(f); });
      children.push(separator(), group);
    }
    status.replaceChildren(...children);
  };

  // Where the figures take too long for a frame (a recording of hours, a weak phone), the stretch follows the pointer at
  // every frame and its figures a few times a second, and once more when the pointer rests.
  let took = 0;
  let told = 0;
  const figures = () => {
    const from = performance.now();
    render();
    told = performance.now();
    took = told - from;
  };
  const follow = () => {
    if (!selection || took <= SLOW_MS || performance.now() - told >= FOLLOW_MS) { figures(); return; }
    drawSelection();
    idle();
    late = setTimeout(figures, FOLLOW_MS);
  };

  // While a stretch is dragged, it is measured, drawn and told to the map at most once a frame; at the end of a
  // gesture (`fit`) it is drawn at once and the map frames it at the next frame.
  const select = (next: Stretch | null, fit: boolean) => {
    selection = next;
    cancelAnimationFrame(frame);
    clearTimeout(late);
    if (fit) {
      render();
      frame = requestAnimationFrame(() => events.emit('select', selection, 'stretch'));
    } else {
      frame = requestAnimationFrame(() => { follow(); events.emit('select', selection, null); });
    }
  };
  const mark = (kind: string | null) => {
    if (!selection) return;
    selection = { ...selection, mark: kind && marks[kind] ? { kind, ...marks[kind] } : null };
    drawSelection();
    idle();
    status.querySelectorAll('[data-mark]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.mark === kind)));
    cancelAnimationFrame(frame);
    events.emit('select', selection, 'stretch');
  };
  const clear = (fitWhole: boolean) => {
    if (!selection) return;
    selection = null;
    render();
    cancelAnimationFrame(frame);
    events.emit('select', null, fitWhole ? 'whole' : null);
  };
  render();

  const range = (k1: number, k2: number, names: [string, string] | null = null): Stretch => ({ a: Math.min(k1, k2), b: Math.max(k1, k2), names });
  const MIN_KM = total / 400; // under ~2 px a drag is a click
  const tap = (k: number) => {
    if (selection && k >= selection.a && k <= selection.b) { clear(true); return; }
    const stage = stages.find((st) => k >= st.a && k <= st.b);
    if (stage) select(range(stage.a, stage.b, stage.names ?? null), true);
    else clear(true);
  };

  // Mouse: hover shows the height, drag picks a stretch, a click the stretch between two stops.
  // Touch: one finger shows the height, two fingers pick the stretch between them, a tap as a click.
  const pointers = new Map<number, number>();
  type Gesture = { kind: 'press' | 'drag'; x0: number; t0: number; mouse: boolean; moved: boolean } | { kind: 'pinch'; before: Stretch | null; cancelled: boolean };
  let gesture: Gesture | null = null;
  const pinchRange = () => {
    const [x1, x2] = [...pointers.values()];
    return range(kmAt(x1!), kmAt(x2!));
  };

  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, e.clientX);
    try { svg.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    if (pointers.size >= 2) {
      if (gesture?.kind !== 'pinch') gesture = { kind: 'pinch', before: selection, cancelled: false };
      hide();
      const r = pinchRange();
      select(r.b - r.a >= MIN_KM ? r : selection, false);
      return;
    }
    if (gesture?.kind === 'pinch') return;
    gesture = { kind: 'press', x0: e.clientX, t0: e.timeStamp, mouse: e.pointerType === 'mouse', moved: false };
    show(e.clientX);
  }, sig);

  svg.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e.clientX);
    if (gesture?.kind === 'pinch') {
      if (pointers.size >= 2) {
        const r = pinchRange();
        if (r.b - r.a >= MIN_KM) select(r, false);
      }
      return;
    }
    if (gesture?.kind === 'press' && Math.abs(e.clientX - gesture.x0) > (gesture.mouse ? 4 : 10)) {
      gesture.moved = true;
      if (gesture.mouse) gesture.kind = 'drag';
    }
    if (gesture?.kind === 'drag') {
      const r = range(kmAt(gesture.x0), kmAt(e.clientX));
      select(r.b - r.a >= MIN_KM ? r : null, false);
    }
    show(e.clientX);
  }, sig);

  const release = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId) || !gesture) return;
    if (gesture.kind === 'pinch') {
      if (e.type === 'pointercancel') gesture.cancelled = true; // the browser scrolls the page: no stretch picked
      if (pointers.size === 0) {
        const g = gesture;
        gesture = null;
        if (g.cancelled) select(g.before, false);
        else if (selection) select(selection, true);
      }
      return;
    }
    const g = gesture;
    gesture = null;
    if (g.kind === 'drag') {
      if (selection) select(selection, true);
      else if (e.type === 'pointerup') tap(kmAt(e.clientX));
    } else if (e.type === 'pointerup' && !g.moved && e.timeStamp - g.t0 < 500) {
      tap(kmAt(e.clientX));
    }
    if (!g.mouse) hide();
  };
  svg.addEventListener('pointerup', release, sig);
  svg.addEventListener('pointercancel', release, sig);
  svg.addEventListener('pointerleave', () => { if (!gesture) hide(); }, sig);

  // Keyboard: the arrows move, with Shift they pick from where they were; the map frames the stretch once Shift is up.
  let anchor: number | null = null;
  let extending = false;
  const extended = () => {
    if (extending && selection) select(selection, true);
    extending = false;
  };
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) { anchor = null; tap(at); }
      return;
    }
    const from = at;
    if (!move(e)) return;
    if (!e.shiftKey) { anchor = null; return; }
    if (anchor === null || !selection) anchor = from;
    const r = range(anchor, at);
    select(r.b - r.a >= MIN_KM ? r : null, false);
    extending = true;
  }, sig);
  svg.addEventListener('keyup', (e) => { if (e.key === 'Shift') extended(); }, sig);
  svg.addEventListener('blur', extended, sig);

  clearButton.addEventListener('click', (e) => {
    clear(true); // the button hides itself
    options.dismissTooltip?.(e);
  }, sig);
  // a button without a name of its own (an icon, a ✕) is named; one with its own text or label keeps it
  if (!clearButton.hasAttribute('aria-label') && !clearButton.hasAttribute('aria-labelledby') && !spokenText(clearButton)) {
    clearButton.setAttribute('aria-label', t('ElevationProfile.Clear'));
  }
  status.addEventListener('click', (e) => {
    const kind = (e.target as Element).closest<HTMLElement>('[data-mark]')?.dataset.mark;
    if (!kind || !selection) return;
    mark(selection.mark?.kind === kind ? null : kind);
    options.dismissTooltip?.(e); // it would cover the climb on the profile
  }, sig);
  document.addEventListener('keydown', (e) => {
    // (not a tooltip's own synthetic Escape, nor one that has closed a dialog of the page)
    if (e.key !== 'Escape' || !e.isTrusted || e.defaultPrevented || !selection) return;
    if (selection.mark) mark(null);
    else clear(true);
  }, sig);

  return {
    ...base,
    select(next, fit = null) {
      selection = onRoute(next, total);
      render();
      events.emit('select', selection, fit);
    },
    clear() { if (selection) { selection = null; render(); } },
  };
}
