/** The map whose state a container shows: another one may be in it by the time the first is destroyed. */
const owners = new WeakMap<HTMLElement, object>();

/** Marks the container for your CSS (`data-rm-state`). */
export function setState(container: HTMLElement, owner: object, state: 'loading' | 'live' | 'error'): void {
  owners.set(container, owner);
  container.setAttribute('data-rm-state', state);
}

/** Takes the state and the route's colour off a container whose map is gone, unless it is another map's by now. */
export function clearState(container: HTMLElement, owner: object): void {
  if (owners.get(container) !== owner) return;
  owners.delete(container);
  container.removeAttribute('data-rm-state');
  container.style.removeProperty('--rm-route-color');
}
