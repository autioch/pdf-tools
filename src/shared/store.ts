export type Listener<T> = (state: T, previous: T) => void;

export interface Store<T> {
  get(): T;
  /** Replace state via a pure updater. Listeners fire only if the reference changed. */
  update(updater: (state: T) => T): void;
  subscribe(listener: Listener<T>): () => void;
}

/** Minimal observable state container. State must be treated as immutable. */
export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<Listener<T>>();

  return {
    get: () => state,
    update(updater) {
      const previous = state;
      state = updater(state);
      if (state === previous) return;
      for (const listener of listeners) listener(state, previous);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
