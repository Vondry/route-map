// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cssColor, DEFAULT_COLOR } from '../../src/color.js';
import { namePin, toElement } from '../../src/dom.js';

describe('cssColor', () => {
  it('lets colours through', () => {
    for (const color of ['#007942', '#fff', 'tomato', 'rgb(0 121 66 / 50%)', 'rgba(0,121,66,.5)', 'hsl(120, 50%, 40%)', 'oklch(0.6 0.1 150)', 'var(--brand)']) {
      expect(cssColor(color)).toBe(color);
    }
  });

  it('replaces what a browser would fetch, or what is no colour', () => {
    for (const color of ['url(https://outside.test/x)', 'u\\72l(https://outside.test/x)', 'var(--x, url(https://outside.test/x))', 'image-set("x" 1x)', 'red, url(x)', 'red; x: y', '']) {
      expect(cssColor(color), color).toBe(DEFAULT_COLOR);
    }
    expect(cssColor(undefined as never)).toBe(DEFAULT_COLOR); // data without one
  });

  it('a colour function with anything but plain values is none, also where no canvas checks it: a server puts it into its page', () => {
    for (const color of ['rgb(</style><script>alert`1`</script>)', 'rgb("><img src=x onerror=alert`1`>)', 'rgb(0} body{display:none} a{color:red)', 'oklch(0;x:y)', 'rgb(\\0)', "hsl('0')"]) {
      expect(cssColor(color), color).toBe(DEFAULT_COLOR);
    }
    for (const color of ['rgb(1 2 3 / 50%)', 'hsl(-120.5deg 50% 50%)', 'oklch(0.7 0.1 none)', 'color(display-p3 1 0 0 / .5)', 'rgba(0,0,0,1e-1)', 'hwb(+90 0% 0%)']) {
      expect(cssColor(color)).toBe(color);
    }
  });
});

describe('with a browser\'s canvas (happy-dom has none)', () => {
  // the canvas' fillStyle: a colour is read back in its own way, anything else leaves the one before
  const READ: Record<string, string> = {
    '#000': '#000000', '#fff': '#ffffff', '#007942': '#007942', black: '#000000', tomato: '#ff6347', 'rgb(0 121 66 / 50%)': 'rgba(0, 121, 66, 0.5)',
    'oklch(0.6 0.1 150)': 'oklch(0.6 0.1 150)', 'color-mix(in srgb, oklch(0.6 0.1 150), oklch(0.6 0.1 150))': 'color(srgb 0.3 0.5 -0.1)',
    'lab(50 0 0 / 0.5)': 'lab(50 0 0 / 0.5)', 'color-mix(in srgb, lab(50 0 0 / 0.5), lab(50 0 0 / 0.5))': 'color(srgb 0.5 0.5 0.5 / 0.5)',
    'color(rec2020 1 0 0)': 'color(rec2020 1 0 0)', // (a browser without color-mix)
  };
  const colors = async () => {
    let fill = '#000000';
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ get fillStyle() { return fill; }, set fillStyle(v: string) { fill = READ[v] ?? fill; } } as never);
    vi.resetModules();
    return import('../../src/color.js');
  };
  afterEach(() => { vi.restoreAllMocks(); vi.resetModules(); });

  it('a word that names no colour is replaced', async () => {
    const { cssColor: css } = await colors();
    expect(css('banana')).toBe(DEFAULT_COLOR);
    for (const color of ['tomato', 'black', '#007942', 'var(--brand)']) expect(css(color)).toBe(color);
  });

  it('mapColor: what every MapLibre reads, whatever CSS takes', async () => {
    const { mapColor } = await colors();
    const box = document.createElement('div');
    document.body.append(box);
    box.style.setProperty('--brand', 'tomato');
    box.style.setProperty('--wrong', 'banana');
    const seen = (color: string) => mapColor(color, box);
    expect(seen('#007942')).toBe('#007942');
    expect(seen('tomato')).toBe('#ff6347');
    expect(seen('rgb(0 121 66 / 50%)')).toBe('rgba(0, 121, 66, 0.5)');
    expect(seen('oklch(0.6 0.1 150)')).toBe('rgba(77,128,0,1)');
    expect(seen('lab(50 0 0 / 0.5)')).toBe('rgba(128,128,128,0.5)');
    expect(seen('var(--brand)')).toBe('#ff6347');
    for (const color of ['banana', 'url(x)', 'var(--wrong)', 'var(--missing)', 'color(rec2020 1 0 0)']) expect(seen(color), color).toBe(DEFAULT_COLOR);
    box.remove();
  });
});

describe('toElement', () => {
  it('the first element of the markup, or its text in a box; an element as it is', () => {
    expect(toElement(' <b>1</b><i>2</i> ').outerHTML).toBe('<b>1</b>');
    expect(toElement('text').outerHTML).toBe('<div>text</div>');
    const element = document.createElement('p');
    expect(toElement(element)).toBe(element);
    expect(toElement('<b></b>').ownerDocument).toBe(document);
  });
});

describe('namePin', () => {
  it('a role for a name, unless the element has one', () => {
    const named = (markup: string, opens = false) => { const el = toElement(markup); namePin(el, 'Start', opens); return [el.getAttribute('role'), el.getAttribute('aria-label')]; };
    expect(named('<span></span>')).toEqual(['img', 'Start']);
    expect(named('<div></div>', true)).toEqual(['button', 'Start']);
    expect(named('<button></button>', true)).toEqual([null, 'Start']);
    expect(named('<i role="note" aria-label="Mine"></i>')).toEqual(['note', 'Mine']);
  });
});
