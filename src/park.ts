/**
 * Keeps a map alive while its page is swapped out (soft navigation, a tab panel, a framework re-render): its element is
 * moved to an off-screen park at its own size, so the WebGL context, the decoded tiles and the style stay, and moved back
 * when the page returns — no reload, no flash.
 */
export interface ParkOptions {
  /** Id of the park element, created at the end of <body> on first use. */
  id?: string;
}

const DEFAULT_PARK_ID = 'route-map-park';

function park(id: string): HTMLElement {
  let element = document.getElementById(id);
  if (!element) {
    element = document.createElement('div');
    element.id = id;
    element.setAttribute('aria-hidden', 'true');
    element.style.cssText = 'position:fixed;left:-200vw;top:0;visibility:hidden;pointer-events:none;overflow:hidden;z-index:-1;';
    document.body.append(element);
  }
  return element;
}

/** Moves the element to the park, keeping its pixel size (a 0 × 0 canvas would lose its picture). */
export function parkElement(element: HTMLElement | null | undefined, options: ParkOptions = {}): void {
  if (!element) return;
  const rect = element.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    element.style.width = `${rect.width}px`;
    element.style.height = `${rect.height}px`;
  }
  element.inert = true;
  const target = park(options.id ?? DEFAULT_PARK_ID);
  if (element.parentElement !== target) target.append(element);
}

/** Undoes parkElement's size and inertness; put the element into its new place afterwards (or before: either works). */
export function restoreElement(element: HTMLElement | null | undefined): void {
  if (!element) return;
  element.style.removeProperty('width');
  element.style.removeProperty('height');
  element.inert = false;
}

/** Whether the element is in a park. */
export const isParked = (element: HTMLElement, options: ParkOptions = {}): boolean =>
  element.parentElement?.id === (options.id ?? DEFAULT_PARK_ID);
