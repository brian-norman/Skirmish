// Setting the scene for a step, and looking at how it goes.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { DropKind, PlayerId, Point, State, Troop, TroopId } from '../sim/types.ts';
import { lengthOf, ME, places, RED } from './places.ts';
import type { LessonView } from './types.ts';

// ---- looking ------------------------------------------------------------------------

/** Two corners of the square round a place, for the camera to show it all. */
export const boxAround = ([x, y]: Point, radius: number): Point[] => [
  [x - radius, y - radius],
  [x + radius, y + radius],
];

/** Whether any of the learner's troops are within `radius` of a place, or will be when they get where they are going. */
export const isAnyHeadingFor = (s: State, [x, y]: Point, radius: number) =>
  s.troops.some((troop) => troop.o === ME && lengthOf(troop.tx - x, troop.ty - y) < radius);

/** How many of somebody's troops are within `radius` of a place. */
export const countNear = (s: State, [x, y]: Point, radius: number, owner: PlayerId = ME) =>
  s.troops.filter((troop) => troop.o === owner && lengthOf(troop.x - x, troop.y - y) < radius).length;

/** A rival whose post is further than this from their base has been sent out. */
const AT_HOME = 150;
/** The rivals who are out on the map, for the learner to fight. */
export const rivalsAway = (s: State): Troop[] =>
  s.troops.filter(
    (troop) => troop.o === RED && lengthOf(troop.tx - places.foe[0], troop.ty - places.foe[1]) > AT_HOME,
  );
/** Is any rival out of their camp? */
export const areRivalsAway = (s: State) => rivalsAway(s).length > 0;

/** The top of the hill, and the highest step of it below that. */
const HILL_WITHIN = 78;
/** So many hold the hill, however many are still coming. */
const ENOUGH_ON_THE_HILL = 12;
/** So many do if nobody else is coming. */
const FEWEST_ON_THE_HILL = 5;
/** Whether the learner's troops have settled on the hill, however many were sent. */
export function isHillHeld(s: State) {
  const [x, y] = places.hill;
  const sent = s.troops.filter(
    (troop) => troop.o === ME && lengthOf(troop.tx - x, troop.ty - y) < HILL_WITHIN,
  );
  const settled = sent.filter((troop) => !troop.moving && troop.high).length;
  if (settled >= ENOUGH_ON_THE_HILL) return true;
  return settled >= FEWEST_ON_THE_HILL && sent.every((troop) => !troop.moving);
}

/** Whether the learner is opening the crate that lies there. */
export const isOpeningCrate = (s: State) => s.drops[0]?.capBy === ME;

/** What a card tells the learner to do before the name of a place. */
export const selectAndTap = (view: LessonView) => (view.sel ? 'Tap' : 'Select all your troops, then tap');

// ---- setting ------------------------------------------------------------------------

/**
 * Put troops on the map: a rival squad, or enough of our own that nobody gets stuck. They are copies of one of the learner's troops, who has any
 * as long as `care` sends more before the last one falls. `facing`: which way they look, in radians.
 */
export function addSquad(
  s: State,
  owner: PlayerId,
  count: number,
  [x, y]: Point,
  facing?: number,
): TroopId[] {
  const model = s.troops.find((troop) => troop.o === ME)!;
  const ids: TroopId[] = [];
  for (let i = 0; i < count; i++) {
    // In a tidy disc, as `Sim.order` has them
    const spotX = x + Math.cos(i * 2.4) * Math.sqrt(i * 58);
    const spotY = y + Math.sin(i * 2.4) * Math.sqrt(i * 58);
    const troop: Troop = {
      ...model,
      id: s.next++,
      o: owner,
      x: spotX,
      y: spotY,
      px: spotX,
      py: spotY,
      tx: spotX,
      ty: spotY,
      a: facing ?? model.a,
      moving: false,
      wp: null,
      wall: 0,
      wait: 0,
      run: 0,
    };
    s.troops.push(troop);
    ids.push(troop.id);
  }
  return ids;
}

/** Whoever is within this of a place needs no new troops there. */
const GATHERED_WITHIN = 240;
/** Sees to it that the learner has at least so many troops near a place, or near the barracks in the middle. New ones come up a little below it. */
export function gatherAtLeast(s: State, count: number, at: Point = places.post) {
  const have = countNear(s, at, GATHERED_WITHIN);
  if (have < count) addSquad(s, ME, count - have, [at[0], at[1] + 45]);
}

/** Has rivals come up at one place and walk to another. */
export function sendRivals(s: State, count: number, from: Point, to: Point) {
  Sim.order(s, RED, addSquad(s, RED, count, from), ...to);
}

/** Takes the rivals who are out off the map. */
export function removeRivalsAway(s: State) {
  const gone = new Set(rivalsAway(s));
  s.troops = s.troops.filter((troop) => !gone.has(troop));
}

/** Has a crate come down, in place of any that is there. */
export function dropCrate(s: State, kind: DropKind, [x, y]: Point) {
  s.drops = [{ id: s.next++, k: kind, x, y, at: s.t + RULES.supply.fall, capBy: Sim.NOBODY, cap: 0 }];
  s.ev.push({ k: 'drop', x, y, kind });
}

/** Gives the learner siege power for as long as a siege crate would. */
export function giveSiegePower(s: State) {
  s.players[ME].siege = s.t + RULES.final.days * RULES.daySeconds;
}
