/** A tiny typed event emitter: `on` returns the function that removes the listener. */
export type Listener<T extends unknown[]> = (...args: T) => void;

export interface Emitter<E extends Record<string, unknown[]>> {
  on<K extends keyof E>(type: K, listener: Listener<E[K]>): () => void;
  off<K extends keyof E>(type: K, listener: Listener<E[K]>): void;
  emit<K extends keyof E>(type: K, ...args: E[K]): void;
  clear(): void;
}

type AnyListener = (...args: unknown[]) => void;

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
      for (const listener of [...(listeners.get(type) ?? [])]) listener(...args);
    },
    clear() {
      listeners.clear();
    },
  };
  return api;
}
