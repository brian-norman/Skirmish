// Telling the page what has happened, for whoever draws it, plays its sounds or reports it.
import type { EventKind, EventMap, GameEvent, State } from './types.ts';

/** Events that are told however busy the moment. */
const NEVER_DROPPED = new Set<EventKind>([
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
]);

/** With this many events waiting to be read, only `NEVER_DROPPED` are still added. */
const MOST_WAITING = 400;

/** Tells of something that happened, in `s.ev`, until somebody empties that. When it is very long only `NEVER_DROPPED` are added. */
export const emit = <Kind extends EventKind>(s: State, kind: Kind, details: EventMap[Kind]) => {
  if (s.ev.length >= MOST_WAITING && !NEVER_DROPPED.has(kind)) return;
  s.ev.push({ k: kind, ...details } as GameEvent); // as `details` is what belongs to `kind`
};
