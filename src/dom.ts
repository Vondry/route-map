/**
 * The parts the library draws, each marked `data-rm` + `data-part="<part>"`: style them with attribute selectors, or give
 * classes per part (`classes`), or draw a part yourself (`render`).
 */
export type Part =
  | 'arrow' | 'arrow-icon' | 'km-label' | 'pin' | 'dot' | 'popup'
  | 'profile' | 'profile-area' | 'profile-line' | 'profile-caution' | 'profile-stop' | 'profile-axis' | 'profile-cursor'
  | 'profile-point' | 'profile-selection' | 'profile-shade' | 'profile-edge' | 'profile-mark' | 'profile-mark-line'
  | 'stretch' | 'stretch-title' | 'stretch-names' | 'stretch-range' | 'stretch-length' | 'stretch-length-label'
  | 'stretch-length-value' | 'figures' | 'figure' | 'figure-value' | 'figure-label' | 'climb-button' | 'climb-value'
  | 'climb-inline-label' | 'separator' | 'sr-only' | 'profile-hover' | 'profile-status' | 'profile-clear' | 'profile-clear-icon' | 'profile-footer';

export type Classes = Partial<Record<Part, string>>;

const SVG = 'http://www.w3.org/2000/svg';

/** Marks an element as a part and adds the part's classes. */
export function asPart<E extends Element>(element: E, part: Part, classes?: Classes): E {
  element.setAttribute('data-rm', '');
  element.setAttribute('data-part', part);
  const extra = classes?.[part];
  if (extra) element.classList.add(...extra.split(/\s+/).filter(Boolean));
  return element;
}

/** An HTML element as a part, with attributes and children. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  part: Part,
  classes?: Classes,
  attrs: Record<string, string | null | undefined> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const element = asPart(document.createElement(tag), part, classes);
  for (const [name, value] of Object.entries(attrs)) if (value != null) element.setAttribute(name, value);
  for (const child of children) if (child) element.append(child);
  return element;
}

/** An SVG element as a part. */
export function s(tag: string, part: Part | null, classes: Classes | undefined, attrs: Record<string, string | number | null | undefined> = {}): SVGElement {
  const element = document.createElementNS(SVG, tag);
  if (part) asPart(element, part, classes);
  for (const [name, value] of Object.entries(attrs)) if (value != null) element.setAttribute(name, String(value));
  return element;
}

/** Text for screen readers only (visually hidden by its own style, so it works without any CSS). */
export function srOnly(text: string, classes?: Classes): HTMLSpanElement {
  const span = h('span', 'sr-only', classes, {}, text);
  span.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
  return span;
}

/** The text a screen reader reads from an element: its text outside aria-hidden parts. */
export function spokenText(element: Element): string {
  let text = '';
  for (const node of element.childNodes) {
    if (node.nodeType === 3) text += node.textContent;
    else if (node instanceof Element && node.getAttribute('aria-hidden') !== 'true') text += spokenText(node);
  }
  return text.trim();
}

/** An element from the given markup or element (a `render` hook may return either). */
export function toElement(value: Element | string): Element {
  if (typeof value !== 'string') return value;
  // a template's content is inert: nothing in it loads or runs before the element is put into the page
  const template = document.createElement('template');
  template.innerHTML = value.trim();
  const element = template.content.firstElementChild;
  if (element) return document.adoptNode(element);
  const box = document.createElement('div');
  box.append(template.content);
  return box;
}

/** Names a pin and, unless it is a control or has a role of its own, gives it the role a name needs. */
export function namePin(element: Element, title: string, opens: boolean): void {
  if (!element.hasAttribute('aria-label')) element.setAttribute('aria-label', title);
  if (!element.matches('button, a[href], img, [role]')) element.setAttribute('role', opens ? 'button' : 'img');
}
