export const DEFAULT_COLOR = '#1f5fa8';

/** `#rgb…`, a name, a colour function with plain values, or one of the page's own variables. */
const COLOR = /^(#[\da-f]{3,8}|[a-z]+|(rgb|hsl)a?\([^()]*\)|(hwb|lab|lch|oklab|oklch|color)\([^()]*\)|var\(--[\w-]+\))$/i;

/**
 * The route's colour as CSS may have it. It comes with the route's data: anything but a colour (`url(…)`, which the
 * browser would fetch) is replaced by the default.
 */
export const cssColor = (color: string): string => (typeof color === 'string' && COLOR.test(color.trim()) ? color : DEFAULT_COLOR);
