export const DEFAULT_COLOR = '#1f5fa8';

/**
 * `#rgb…`, a name, a colour function with plain values, or one of the page's own variables. A server has no canvas to read
 * the colour with and may put it into its page's CSS: nothing in it may end a declaration, a <style> or an attribute.
 */
const COLOR = /^(#[\da-f]{3,8}|[a-z]+|((rgb|hsl)a?|hwb|lab|lch|oklab|oklch|color)\([\w\s.,%/+-]*\)|var\(--[\w-]+\))$/i;

let pen: CanvasRenderingContext2D | null | undefined;

/** The colour as the browser reads it (`#rrggbb`, `rgba(…)`, `oklch(…)`), null when it is none; as given without a canvas. */
function read(color: string): string | null {
  pen ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!pen) return color;
  // what is no colour leaves the one before
  const after = (before: string) => { pen!.fillStyle = before; pen!.fillStyle = color; return String(pen!.fillStyle); };
  const black = after('#000');
  return black === after('#fff') ? black : null;
}

const isVariable = (color: string) => /^var\(/i.test(color);

/**
 * The route's colour as CSS may have it. It comes with the route's data: anything but a colour (`url(…)`, which the
 * browser would fetch; a word that names none) is replaced by the default.
 */
export function cssColor(color: string): string {
  const text = typeof color === 'string' ? color.trim() : '';
  return COLOR.test(text) && (isVariable(text) || read(text) !== null) ? color : DEFAULT_COLOR;
}

/**
 * The same colour for a map's layer. MapLibre leaves out a layer whose colour it cannot read, and it reads less than CSS
 * does: a variable is looked up on the map's container, a colour of another space (`oklch(…)`) is turned into sRGB.
 */
export function mapColor(color: string, container: Element): string {
  let css = cssColor(color).trim();
  if (isVariable(css)) css = cssColor(getComputedStyle(container).getPropertyValue(css.slice(4, -1).trim())).trim();
  if (isVariable(css)) return DEFAULT_COLOR;
  const seen = read(css);
  if (!seen || !pen || /^(#|rgb)/.test(seen)) return seen ?? DEFAULT_COLOR;
  const srgb = read(`color-mix(in srgb, ${css}, ${css})`)?.match(/^color\(srgb ([^ ]+) ([^ ]+) ([^ )]+)(?: \/ ([^ )]+))?\)$/);
  if (!srgb) return DEFAULT_COLOR;
  const [r, g, b] = srgb.slice(1, 4).map((v) => Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 255));
  return `rgba(${r},${g},${b},${srgb[4] ?? 1})`;
}
