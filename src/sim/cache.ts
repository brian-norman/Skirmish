// Where whatever is worked out once about a state is kept, beside the state, so that this stays plain JSON.
import type { Cache, State } from './types.ts';

/** What is remembered about each state, for as long as that state is around. */
const caches = new WeakMap<State, Cache>();

/** The state that was asked about last, and what is remembered about it. It is asked for all the time, and nearly always for the same state. */
let latestState: State | null = null;
let latestCache: Cache | null = null;

/** What is remembered about this state. Whoever changes the walls in place sets its `walls` to null. The rest notices changes by itself. */
export const cacheOf = (s: State): Cache => {
  if (s === latestState) return latestCache!; // the two are set together
  let cache = caches.get(s);
  if (!cache) {
    cache = { walls: null, troops: null };
    caches.set(s, cache);
  }
  latestState = s;
  latestCache = cache;
  return cache;
};

/** One empty list for all who have nothing to list, so that no new one is made each time. Never add to it. */
export const NO_ITEMS: never[] = [];

/** The side of the squares that remember where deep water, forests and hills are, in map units. */
export const GROUND_SQUARE = 32;
