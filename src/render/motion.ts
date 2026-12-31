// Little movements that are only for show, and the shaking of the ground: when each began. What they look like is up to the layers.
import type { Seen } from '../seen.ts';
import type { StructId, Troop, TroopId, WallId } from '../sim/types.ts';
import type { Lunge } from './types.ts';

/** How long the lunge of a troop and the rattle of a wall last, in seconds. */
export const LUNGE_LASTS = 0.26;
const RATTLE_LASTS = 0.16;
/** The same for the beat of a building. */
export const BEAT_LASTS = 0.3;

/** Seconds between one troop's hop and the next one's, and the longest that any waits. */
const HOP_GAP = 0.003;
const LONGEST_HOP_DELAY = 0.12;

/**
 * Little movements that belong to the picture, not the war: arriving, hopping to an order, lunging in a duel. Here and in the lists below, all by
 * `View.now`.
 */
export const motion = {
  shake: 0, // how far the ground shakes, in pixels
  firstSeen: new WeakMap<object, number>(), // when each thing was first seen
  hopAt: new WeakMap<object, number>(), // when each troop hops
};

/** Troops who dart at their rival in a duel. */
export const lunges = new Map<TroopId, Lunge>();

/** When each wall was last struck, which shakes it. */
export const rattles = new Map<WallId, number>();

/** When each building last trained a troop, which makes it swell. */
export const beats = new Map<StructId, number>();

/** How long ago it was first seen. Now, if this is the first time. */
export const ageOf = (thing: object, now: number) => {
  const since = motion.firstSeen.get(thing);
  if (since !== undefined) return now - since;
  motion.firstSeen.set(thing, now);
  return 0;
};

/** Makes troops hop, one after another, because they were picked up or have an order. `now` is `View.now`. */
export function hop(troops: readonly Seen<Troop>[], now: number): void {
  troops.forEach((troop, i) => motion.hopAt.set(troop, now + Math.min(LONGEST_HOP_DELAY, i * HOP_GAP)));
}

/** Forgets the lunges, rattles and beats that are over. */
export function forgetPastMoves(now: number) {
  for (const [id, [since]] of lunges) if (now - since > LUNGE_LASTS) lunges.delete(id);
  forgetPast(rattles, RATTLE_LASTS, now);
  forgetPast(beats, BEAT_LASTS, now);
}

/** Takes off the list whatever began longer ago than it lasts. */
function forgetPast(moments: Map<number, number>, lasts: number, now: number) {
  for (const [id, since] of moments) if (now - since > lasts) moments.delete(id);
}
