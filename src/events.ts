/** A tiny typed event emitter: `on` returns the function that removes the listener. */
export type Listener<T extends unknown[]> = (...args: T) => void;

export interface Emitter<E extends Record<string, unknown[]>> {
  on<K extends keyof E>(type: K, listener: Listener<E[K]>): () => void;
  off<K extends keyof E>(type: K, listener: Listener<E[K]>): void;
  /** Calls the listeners; one that throws stops neither the others nor you. */
  emit<K extends keyof E>(type: K, ...args: E[K]): void;
  clear(): void;
}

type AnyListener = (...args: unknown[]) => void;

/** What a listener throws is an uncaught error of the page, as in an event listener of the browser's: seen, stopping nobody. */
function report(error: unknown): void {
  if (typeof reportError === 'function') reportError(error);
  else setTimeout(() => { throw error; });
}

export function emitter<E extends Record<string, unknown[]>>(): Emitter<E> {
  const listeners = new Map<keyof E, Set<AnyListener>>();
  const api: Emitter<E> = {
    on(type, listener) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(listener as unknown as AnyListener);
      return () => api.off(type, listener);
    },
    off(type, listener) {
      listeners.get(type)?.delete(listener as unknown as AnyListener);
    },
    emit(type, ...args) {
      for (const listener of [...(listeners.get(type) ?? [])]) {
        try { listener(...args); } catch (error) { report(error); }
      }
    },
    clear() {
      listeners.clear();
    },
  };
  return api;
}
