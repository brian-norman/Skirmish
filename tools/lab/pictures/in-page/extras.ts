// What a scene can put in front of the camera, for whatever shows only sometimes.
import type { ExtraName } from '../kinds.ts';
import { explosions, events } from './events.ts';
import { duel, ghosts, hands, marks, mission, names, tower } from './hands.ts';
import type { Stage } from './stage.ts';
import { airstrikes, attacked, crates, honours, rubble } from './things.ts';

/** Each is called before every frame, after the steps of the war, and puts something in the war or in the view. */
export const extras: Record<ExtraName, (stage: Stage) => void> = {
  airstrikes,
  attacked,
  crates,
  duel,
  events,
  explosions,
  ghosts,
  hands,
  honours,
  marks,
  mission,
  names,
  rubble,
  tower,
};
