// Telling the page what has happened, for whoever draws it, plays its sounds or reports it.
import type { EventKind, EventMap, GameEvent, State } from './types.ts';

const BIG = new Set<EventKind>([
  'take',
  'out',
  'over',
  'day',
  'drop',
  'open',
  'aim',
  'boom',
  'crown',
  'stand',
  'final',
  'spent',
]); // never dropped, however busy the moment

const emit = <K extends EventKind>(s: State, k: K, o: EventMap[K]) => {
  if (s.ev.length < 400 || BIG.has(k)) s.ev.push({ k, ...o } as GameEvent); // as `o` is what belongs to `k`
};

export { emit };
