// Listening to the war, one frame after the other: its events, what changes without one, and the mood of the music. Reads the state and its events, and
// never changes them.
import type { SeenWar } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import { newEar } from './ear.ts';
import type { Ear } from './ear.ts';
import { hearEvent } from './heard-events.ts';
import type { Ears } from './hearing.ts';
import { hearMelee, ownDuels, weightOfDuels } from './melee.ts';
import { lookAround, nextHeat, nextPulse, sizeOf } from './mood.ts';
import { orchestra, playTouch } from './player.ts';
import type { Listening } from './types.ts';
import { hearUnannounced } from './unannounced.ts';

/** Seconds between two looks round. */
const LOOK_EVERY = 0.25;
/** However many duels you fight at once, no more dice are heard. */
const MOST_DICE = 3;

/** What is remembered of the war that is on. Null until the first. */
let ear: Ear | null = null;

/** The ear for this war. With another war it starts afresh. */
function earFor(s: SeenWar): Ear {
  if (ear?.war !== s) ear = newEar(s);
  return ear;
}

/** The dice of your own duels. The step of the music makes them sound different each time. */
function hearDice(duels: number): void {
  for (let i = 0; i < Math.min(MOST_DICE, duels); i++) playTouch('dice', orchestra.step + i);
}

/** Tells the music about the fighting and the size of the war. */
function followWar(s: SeenWar, me: PlayerId | null, current: Ear, seconds: number, calm: boolean): void {
  const { mood } = orchestra;
  const isRaided = me !== null && s.structs.some((struct) => struct.o === me && struct.capBy >= 0);
  current.pulse = nextPulse(current.pulse, weightOfDuels(s.ev, me), seconds);
  mood.heat = nextHeat(mood.heat, current.pulse, isRaided, seconds);
  mood.size = sizeOf(s.troops.length);
  mood.day = s.day;
  mood.calm = calm;
}

/** Hears one frame of the war, as `me` or, with null, as somebody who only watches. Takes in the events of `s.ev`, so call it once for each. */
export function feed(
  s: SeenWar,
  me: PlayerId | null,
  {
    calm = false,
    dt = 0.016,
    cam: camera = null,
    W: width = 1000,
    H: height = 700,
    speed = 1,
  }: Listening = {},
): void {
  const current = earFor(s);
  const ears: Ears = { camera, width, height };
  current.now += dt;
  if (me !== null && orchestra.engine) {
    const frame = { s, me, ear: current, ears, speed };
    for (const event of s.ev) hearEvent(frame, event);
    hearMelee(frame);
    hearDice(ownDuels(s.ev, me));
    if (!calm) hearUnannounced(frame);
  }
  if (current.now >= current.nextLookAt) {
    current.nextLookAt = current.now + LOOK_EVERY;
    Object.assign(orchestra.mood, lookAround(s, me, ears));
  }
  followWar(s, me, current, dt, calm);
}
