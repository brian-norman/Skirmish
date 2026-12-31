// Little movements that are only for show, and the shaking of the ground: when each began. What they look like is up to the layers.
import type { Seen } from '../seen.ts';
import type { StructId, Troop, TroopId, WallId } from '../sim/types.ts';
import type { Lunge } from './types.ts';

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
export const ageOf = (o: object, now: number) => {
  let t = motion.firstSeen.get(o);
  if (t === undefined) motion.firstSeen.set(o, (t = now));
  return now - t;
};

/** Makes troops hop, one after another, because they were picked up or have an order. `now` is `View.now`. */
export function hop(list: readonly Seen<Troop>[], now: number): void {
  list.forEach((t, i) => motion.hopAt.set(t, now + Math.min(0.12, i * 0.003)));
}

/** Forgets the lunges, rattles and beats that are over. */
export function forgetPastMoves(now: number) {
  for (const [m, d] of [
    [lunges, 0.26],
    [rattles, 0.16],
    [beats, 0.3],
  ] as [Map<number, Lunge | number>, number][]) {
    for (const [k, v] of m) if (now - ((v as Lunge)[0] ?? v) > d) m.delete(k); // a plain moment has no [0]
  }
}
