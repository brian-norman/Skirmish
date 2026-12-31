// Where whatever is worked out once about a state is kept, beside the state, so that this stays plain JSON.
import type { Cache, State } from './types.ts';

// Lookup tables live outside the state so the state stays plain JSON.
const caches = new WeakMap<State, Cache>();
let latestState: State | null = null;
let latestCache: Cache | null = null; // asked for all the time, and nearly always for the same state

export const cacheOf = (s: State): Cache => {
  if (s === latestState) return latestCache!; // the two are set together
  let c = caches.get(s);
  if (!c) caches.set(s, (c = { walls: null, troops: null }));
  latestState = s;
  return (latestCache = c);
};
export const NO_ITEMS: never[] = [];
export const GROUND_SQUARE = 32;
