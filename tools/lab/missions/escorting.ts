// Plans for the missions about something that moves, or that has to be fetched, guarded or chased.
import * as Sim from '../../../src/sim.ts';
import type { Point, Struct } from '../../../src/sim/types.ts';
import {
  away,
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
  storm,
  strike,
  troopsNear,
  type Situation,
} from './hands.ts';
import { fetchCrates, robWagons } from './supplies.ts';

/** With the trolley, all the way. */
export function tea({ s, isKeen, free, post }: Situation) {
  const trolley = s.drops.find((drop) => drop.own === ME);
  if (!trolley) return;
  const place = placeOf(trolley);
  const withIt = troopsNear(s, ME, place, 60).length;
  const foes = troopsNear(s, FOE, place, 260);
  if (withIt >= (isKeen ? 14 : 9)) claim(s, free, post);
  if (isKeen && foes.length > 8 && away(foes[0], place) > 140) strike(s, placeOf(foes[0]));
  const others = free.filter((troop) => away(troop, place) > 60);
  send(s, others.slice(isKeen ? 0 : 4), place);
}

/** Every wagon, and grey buildings with those who are left. */
export function parcels(situation: Situation) {
  const { s, free, post } = situation;
  robWagons(situation, 0.7);
  if (free.length > 8) claim(s, free, post);
}

/** The same with more of them. */
export function mail(situation: Situation) {
  const { s, isKeen, free, post } = situation;
  robWagons(situation, isKeen ? 0.75 : 1);
  if (free.length > 10) claim(s, free, post);
}

/** Against the Magpie: be where the crates are. Keen bombs whoever opens one alone. */
export function crates(situation: Situation) {
  const { s, isKeen, free, post } = situation;
  if (isKeen && s.players[ME].inv.strike) {
    for (const crate of s.drops) {
      const place = placeOf(crate);
      const isTheirs = troopsNear(s, FOE, place, 55).length > 5 && !troopsNear(s, ME, place, 62).length;
      if (isTheirs) strike(s, place);
    }
  }
  fetchCrates(situation, s.drops.length > 1 ? 0.6 : 1);
  if (!s.drops.length && free.length > 12) claim(s, free, post);
}

/** Takes the hoard crate by crate, without leaving home empty. */
export function pantry(situation: Situation) {
  const { s, isKeen, free, base, post } = situation;
  claim(s, free, post);
  if (isKeen) fetchCrates(situation, 0.5);
  const guards = free.filter((troop) => away(troop, placeOf(base)) < 200).slice(0, isKeen ? 9 : 4);
  const crew = free.filter((troop) => !guards.includes(troop)).filter(isNotTaking(s));
  if (!crew.length) return;
  const crate = s.drops.filter((drop) => drop.own === FOE).sort(byDistance(middleOf(crew)))[0];
  if (!crate) return;
  const place = placeOf(crate);
  const there = crew.filter((troop) => away(troop, place) < 66).length;
  const foes = troopsNear(s, FOE, place, 130).length;
  if (there > 3 && !foes) return;
  if (crew.length < (isKeen ? foes * 1.6 + 10 : 20)) return;
  if (isKeen && foes > 4) strike(s, place);
  send(s, crew, place);
}

/** The gates in the wall, the first of which is the one to break through. */
const GATES: Point[] = [
  [1180, 575],
  [1180, 245],
  [1180, 905],
];

/** Everyone for the siege crate. Then through the wall with it, or home when the foe has it. */
export function hammer({ s, isKeen, free, base, post }: Situation) {
  claim(s, free, post);
  const gate = GATES.find((place) => !isHeld(s)(place)) || GATES[0];
  const home = placeOf(base);
  const crate = s.drops.find((drop) => drop.k === 'siege');
  const army = ours(s).filter(isNotTaking(s));
  if (isKeen) build(s, 'castle', [base.x + 80, base.y]);
  if (Sim.sieging(s, ME)) {
    send(
      s,
      army.filter((troop) => headedAway(troop, gate) > 60),
      gate,
    );
  } else if (Sim.sieging(s, FOE)) {
    send(
      s,
      army.filter((troop) => headedAway(troop, home) > 90),
      home,
    );
  } else if (crate && s.t > crate.at - 12) {
    const place = placeOf(crate);
    const crew = isKeen ? army : army.slice(8);
    send(
      s,
      crew.filter((troop) => headedAway(troop, place) > 70),
      place,
    );
  }
}

/** The places on the road that the Major takes. */
const ROAD: Point[] = [
  [1500, 330],
  [1230, 420],
  [950, 300],
  [700, 520],
  [480, 760],
  [240, 850],
];
/** Where the Major starts. */
const MAJOR_FROM: Point = [1690, 200];

/** Is this building one that the foe has put beside the road? */
const isRoadblock = (struct: Struct) =>
  struct.o === FOE && struct.k === 'barracks' && ROAD.some(([x, y]) => away(struct, [x + 20, y - 70]) < 5);

/** Clears the road from its far end, and then goes with the Major. */
export function medal(situation: Situation) {
  const { s, free, post } = situation;
  if (s.mission?.id !== 'medal') return;
  const major = s.mission.at;
  // Before the claim, which gives some of them an order.
  const crew = free.filter(isNotTaking(s));
  claim(s, free, post);
  const furthest = s.structs
    .filter(isRoadblock)
    .sort(byDistance(major ?? MAJOR_FROM))
    .pop();
  if (furthest) {
    storm(situation, crew, placeOf(furthest), 22);
    return;
  }
  const place = major || ROAD[0];
  send(
    s,
    crew.filter((troop) => away(troop, place) > 90),
    place,
  );
}

/** Everyone home, behind a castle. */
export function siege({ s, isKeen, free, base }: Situation) {
  const home = placeOf(base);
  if (isKeen) {
    build(s, 'castle', [base.x + 70, base.y - 40]);
    build(s, 'barracks', [base.x - 60, base.y]);
    const foes = troopsNear(s, FOE, home, 150);
    if (foes.length > 7) strike(s, placeOf(foes[0]));
  }
  if (!isKeen && !s.day) return;
  send(
    s,
    free.filter((troop) => away(troop, home) > 110),
    home,
  );
}
