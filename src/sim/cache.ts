// Where whatever is worked out once about a state is kept, beside the state, so that this stays plain JSON.
import type { Cache, State } from './types.ts';

// Lookup tables live outside the state so the state stays plain JSON.
const caches = new WeakMap<State, Cache>();
let last: State | null = null;
let lastCache: Cache | null = null; // asked for all the time, and nearly always for the same state

const cache = (s: State): Cache => {
  if (s === last) return lastCache!; // the two are set together
  let c = caches.get(s);
  if (!c) caches.set(s, (c = { walls: null, troops: null }));
  last = s;
  return (lastCache = c);
};
const NONE: never[] = [];
const SC = 32;

export { cache, NONE, SC };
