// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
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
