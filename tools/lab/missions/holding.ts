// Plans for the missions in which places have to be held.
import * as Campaign from '../../../src/campaign.ts';
import * as Sim from '../../../src/sim.ts';
import type { MissionWar, Point } from '../../../src/sim/types.ts';
import {
  away,
  beyondGuards,
  build,
  byDistance,
  claim,
  FOE,
  headedAway,
  isHeld,
  isNotTaking,
  ME,
  middleOf,
  ours,
  placeOf,
  send,
  sendNearest,
  storm,
  strike,
  troopsNear,
  type Situation,
} from './hands.ts';

const HIVES: Point[] = [
  [930, 650],
  [930, 230],
  [1240, 790],
  [1450, 230],
  [1510, 600],
];

/** One hive after the other, with a small party by night and a big one by day. */
export function honey(situation: Situation) {
  const { s, isKeen, free, post } = situation;
  claim(s, free, post);
  const held = HIVES.filter(isHeld(s));
  const next = HIVES.find((hive) => !held.includes(hive));
  if (!next) return;
  const hour = ((s.t / Sim.RULES.daySeconds) % 1) * 24;
  const isNight = hour > Sim.RULES.evening - 2 && hour < 22;
  const keenParty = isNight ? 16 : 32;
  const crew = beyondGuards(s, free.filter(isNotTaking(s)), held, 4);
  storm(situation, crew, next, isKeen ? keenParty : 26);
}

/** The places that the crown is about, the nearest and least guarded first. */
export function crowning(situation: Situation) {
  const { s, isKeen, free } = situation;
  const start = { ...s, t: 0 } as MissionWar; // the bots only play missions
  const places = Campaign.marks(start).flatMap((mark) => (mark.r ? [mark.at] : []));
  const held = places.filter(isHeld(s));
  const crew = beyondGuards(s, free.filter(isNotTaking(s)), held, isKeen ? 5 : 4);
  const middle = middleOf(crew);
  const effort = (place: Point) =>
    Math.hypot(place[0] - middle[0], place[1] - middle[1]) + troopsNear(s, FOE, place, 150).length * 12;
  const next = places.filter((place) => !held.includes(place)).sort((a, b) => effort(a) - effort(b))[0];
  if (next) storm(situation, crew, next, isKeen ? 10 : 16);
}

const CAMPS: Point[] = [
  [560, 620],
  [1120, 830],
  [1500, 330],
];

/** One camp after the other. */
export function orchard(situation: Situation) {
  const { s, isKeen, free, post } = situation;
  claim(s, free, post);
  const next = CAMPS.find((camp) => !isHeld(s)(camp));
  if (next) storm(situation, free.filter(isNotTaking(s)), next, isKeen ? 24 : 26);
}

const QUARRIES: Point[] = [
  [450, 480],
  [1120, 800],
  [1210, 290],
];

/** Some at every quarry, and keen has more where the foe is. */
export function stones({ s, isKeen, free }: Situation) {
  const loose = free.filter((troop) => !QUARRIES.some((quarry) => away(troop, quarry) < 90));
  for (const quarry of QUARRIES) {
    const here = ours(s).filter((troop) => headedAway(troop, quarry) < 80).length;
    const foes = troopsNear(s, FOE, quarry, 170).length;
    const wanted = isKeen ? Math.max(9, foes * 1.5 + 3) : 7;
    if (here < wanted) sendNearest(s, loose, quarry, Math.ceil(wanted - here));
  }
}

const DOORS: Point[] = [
  [490, 330],
  [1240, 390],
  [830, 1010],
];

/** Some at every door, and keen has more where it is needed. */
export function posts({ s, isKeen, free }: Situation) {
  const guard = isKeen ? 8 : 12;
  for (const door of DOORS) {
    const isOurs = s.structs.some((struct) => struct.o === ME && away(struct, door) === 0);
    const foes = troopsNear(s, FOE, door, 170).length;
    const here = ours(s).filter((troop) => headedAway(troop, door) < 80).length;
    const wanted = isKeen && (foes || !isOurs) ? Math.max(guard, foes * 1.6 + 4) : guard;
    if (here >= wanted) continue;
    const crew = free
      .filter((troop) => !DOORS.some((other) => away(troop, other) < 100))
      .sort(byDistance(door))
      .slice(0, Math.ceil(wanted - here));
    send(s, crew, door);
  }
}

const HILLTOP: Point = [800, 550];

/** Everyone up the hill, with a castle there and airstrikes on whoever comes. */
export function tower({ s, isKeen, free, post }: Situation) {
  if (isKeen) claim(s, free, post);
  const onTop = troopsNear(s, ME, HILLTOP, 90).length;
  if (onTop > 8) build(s, 'castle', [800, 610]);
  if (s.players[ME].inv.strike) {
    const foes = troopsNear(s, FOE, [900, 550], 90);
    if (foes.length > 7) strike(s, placeOf(foes[0]));
  }
  const crew = free.filter((troop) => away(troop, HILLTOP) > 100);
  if (onTop || crew.length >= (isKeen ? 22 : 24)) send(s, crew, HILLTOP);
}

const PARADE_NORTH: Point = [1150, 260];

/** Between the marching army and where it is going, and later also in the north. */
export function parade({ s, isKeen, free, post }: Situation) {
  claim(s, free, post);
  const south: Point = isKeen ? [1120, 520] : [1180, 540];
  if (isKeen) build(s, 'castle', [1130, 590]);
  if (s.players[ME].inv.strike) {
    const foes = troopsNear(s, FOE, [1250, 540], 70);
    if (foes.length > 7) strike(s, [1235, 540]);
  }
  const hasTwoRoads = isKeen && s.mission!.sent! > 1; // the bots only play missions
  const inNorth = hasTwoRoads ? troopsNear(s, ME, PARADE_NORTH, 110).length : Infinity;
  const NORTH_GUARD = 30;
  if (inNorth < NORTH_GUARD) {
    const crew = free
      .toSorted(byDistance(PARADE_NORTH))
      .filter((troop) => away(troop, PARADE_NORTH) > 110)
      .slice(0, NORTH_GUARD - inNorth);
    send(s, crew, PARADE_NORTH);
  }
  // Those who were just sent north are moving.
  const rest = free
    .filter((troop) => away(troop, PARADE_NORTH) > 120 && !troop.moving && away(troop, south) > 110)
    .filter(isNotTaking(s));
  send(s, rest, south);
}
