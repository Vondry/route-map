// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { emitter } from '../../src/events.js';
import { h, spokenText, srOnly, toElement } from '../../src/dom.js';

describe('emitter', () => {
  it('on, the returned off, off, clear', () => {
    const events = emitter<{ ping: [number] }>();
    const a = vi.fn();
    const b = vi.fn();
    const offA = events.on('ping', a);
    events.on('ping', b);
    events.emit('ping', 1);
    offA();
    events.emit('ping', 2);
    events.off('ping', b);
    events.emit('ping', 3);
    events.on('ping', a);
    events.clear();
    events.emit('ping', 4);
    expect(a.mock.calls).toEqual([[1]]);
    expect(b.mock.calls).toEqual([[1], [2]]);
  });
});

describe('dom', () => {
  it('h skips empty attributes and children; srOnly hides itself; toElement takes markup or an element', () => {
    const el = h('span', 'figure', { figure: 'a  b' }, { title: 'x', 'data-none': null }, 'text', null, false, h('b', 'figure-value'));
    expect(el.outerHTML).toBe('<span data-rm="" data-part="figure" class="a b" title="x">text<b data-rm="" data-part="figure-value"></b></span>');
    expect(srOnly('hidden').style.position).toBe('absolute');
    const b = document.createElement('b');
    expect(toElement(b)).toBe(b);
    expect(toElement(' <i>x</i> ').tagName).toBe('I');
    expect(toElement('plain').tagName).toBe('DIV');
  });
});

describe('spokenText', () => {
  it('the text outside aria-hidden parts', () => {
    const el = document.createElement('button');
    el.innerHTML = '<span aria-hidden="true">✕</span> Clear <b>it <i aria-hidden="true">!</i></b>';
    expect(spokenText(el)).toBe('Clear it');
    el.innerHTML = '<span aria-hidden="true">✕</span>';
    expect(spokenText(el)).toBe('');
  });
});
