// Who is who on the practice map, and where things are on it.
import type { State, Struct } from '../sim/types.ts';
import type { Places } from './types.ts';

/** The learner. */
export const ME = 0;
/** The rival. */
export const RED = 1;

/** How long the way (x, y) is. Nothing compares this map between browsers, so the built-in one will do. */
export const lengthOf = Math.hypot;

/** Where things are on the map that is being played. There is one for the whole module: `lay` sets it, and everybody else reads it. */
export let places: Places;

/** Decides where things are. `build` does it too, so this is only needed on its own to come back to a saved lesson. */
export function lay(portrait: boolean): void {
  places = portrait ? placesStanding() : placesLying();
}

// Made anew each time, as the war keeps some of these lists.

const placesStanding = (): Places => ({
  w: 800,
  h: 1240,
  me: [400, 940],
  post: [400, 600],
  foe: [400, 250],
  spot: [165, 760],
  keep: [575, 765],
  camp: [150, 590],
  crate: [665, 610],
  gate: [400, 382],
  river: [
    [-40, 452],
    [400, 452],
    [1400, 452],
  ],
  wood: [655, 905],
  bait: [735, 700],
  lure: [735, 1100],
  hill: [130, 965],
  climb: [130, 1115],
  bridge: [655, 452, 0, 1],
  over: [655, 345],
  lake: [690, 205, 68],
  shore: [690, 75],
});

const placesLying = (): Places => ({
  w: 1320,
  h: 820,
  me: [270, 420],
  post: [645, 420],
  foe: [1040, 420],
  spot: [380, 180],
  keep: [560, 580],
  camp: [640, 165],
  crate: [700, 645],
  gate: [908, 420],
  river: [
    [832, -40],
    [832, 410],
    [832, 1500],
  ],
  wood: [470, 715],
  bait: [690, 765],
  lure: [250, 765],
  hill: [150, 145],
  climb: [150, 16],
  bridge: [832, 640, 1, 0],
  over: [945, 640],
  lake: [1090, 700, 72],
  shore: [1235, 700],
});

/** The barracks in the rival camp, which the first step puts there: so far above its middle. */
export const CAMP_BARRACKS_ABOVE = 34;
/** The barracks itself. */
export const campBarracks = (s: State): Struct =>
  s.structs.find(
    (struct) => struct.x === places.camp[0] && struct.y === places.camp[1] - CAMP_BARRACKS_ABOVE,
  )!;

/** The rival's base, which stands until the lesson is over. */
export const rivalBase = (s: State): Struct =>
  s.structs.find((struct) => struct.x === places.foe[0] && struct.y === places.foe[1])!;
