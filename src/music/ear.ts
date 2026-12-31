// What somebody who listens to the war remembers of it, to notice what is new, and how they hear a noise.
import type { SeenWar } from '../seen.ts';
import type { DropId, PlayerId, StructId } from '../sim/types.ts';
import { arrivalFrom, mayRepeat, SOFTEST } from './hearing.ts';
import type { Ears } from './hearing.ts';
import { hourOf } from './mood.ts';
import { playNoiseOf } from './player.ts';
import type { NoiseName, NoiseNotes, Noises } from './types.ts';

/** What was true of the war a moment ago. Each war has an ear of its own. */
export interface Ear {
  war: SeenWar;
  /** Seconds of listening so far. */
  now: number;
  /** When each noise was last heard, on that clock. */
  heardAt: Map<NoiseName, number>;
  /** How many parts of its dial you have filled, for each building and crate, and -1 where it is not you. */
  dials: Map<StructId | DropId, number>;
  /** The crates that have touched down. */
  landed: Set<DropId>;
  /** The hour of the war. */
  hour: number;
  /** The mission's foe has called troops together. */
  isFoeGathering: boolean;
  /** When to look round again, on the clock `now`. */
  nextLookAt: number;
  /** How the fighting is felt just now: a share that jumps with every clash. The heat of the music follows it. */
  pulse: number;
}
/** One frame of the war, for somebody who plays in it. */
export interface Frame {
  s: SeenWar;
  me: PlayerId;
  ear: Ear;
  ears: Ears;
  /** How many times as fast as usual the war goes, 0 when it stands still. */
  speed: number;
}

/** Whether the mission's foe has called troops together. */
export const isFoeGathering = (s: SeenWar): boolean => !!s.mission?.band?.length;

/** An ear for this war, which takes everything as it is now for granted. */
export const newEar = (war: SeenWar): Ear => ({
  war,
  now: 0,
  heardAt: new Map(),
  dials: new Map(),
  landed: new Set(war.drops.filter((drop) => war.t >= drop.at).map((drop) => drop.id)),
  hour: hourOf(war),
  isFoeGathering: isFoeGathering(war),
  nextLookAt: 0,
  pulse: 0,
});

/** Makes a noise at a place on the map, unless it is too far away or the same was heard a moment ago. */
export function hear<Name extends NoiseName>(
  { ear, ears }: Frame,
  name: Name,
  x: number,
  y: number,
  notes: NoiseNotes<Noises[Name]> = {},
): void {
  const { loud = 1, ...instead } = notes;
  const how = { ...arrivalFrom(ears, x, y), ...instead };
  how.v *= loud;
  if (how.v < SOFTEST || !mayRepeat(name, ear.now, ear.heardAt.get(name))) return;
  ear.heardAt.set(name, ear.now);
  playNoiseOf(name, how);
}
