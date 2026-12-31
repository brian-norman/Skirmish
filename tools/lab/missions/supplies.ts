// How the bots go for crates and wagons.
import * as Sim from '../../../src/sim.ts';
import type { Drop, Point, Troop } from '../../../src/sim/types.ts';
import {
  away,
  FOE,
  headedAway,
  ME,
  ours,
  placeOf,
  sendNearest,
  strike,
  troopsNear,
  type Situation,
} from './hands.ts';

/** Sends as many as are missing, but no more than this share of those who are free. */
function sendMissing({ s, free }: Situation, place: Point, missing: number, share: number) {
  sendNearest(s, free, place, Math.min(Math.ceil(missing), Math.ceil(free.length * share)));
}

/** Goes for loose crates with enough to matter. */
export function fetchCrates(situation: Situation, share: number) {
  const { s, isKeen } = situation;
  const loose = s.drops.filter((drop) => !(drop.own! >= 0)).sort((a, b) => a.at - b.at);
  for (const crate of loose) {
    if (!isKeen && s.t < crate.at) continue;
    const place = placeOf(crate);
    const here = ours(s).filter((troop) => headedAway(troop, place) < 70 || away(troop, place) < 60).length;
    const wanted = isKeen ? Math.max(9, troopsNear(s, FOE, place, 200).length * 1.5 + 4) : 9;
    if (here < wanted) sendMissing(situation, place, wanted - here, share);
  }
}

/** How far the nearest of these is from a place. */
const nearest = (troops: Troop[], place: Point) =>
  troops.reduce((least, troop) => Math.min(least, away(troop, place)), 1e9);

/** Where a wagon will be when the nearest of these get there. */
function meetingPlace(wagon: Drop, troops: Troop[]) {
  let place = placeOf(wagon);
  for (let i = 0; i < 3; i++) {
    place = placeOf(Sim.whither(wagon, nearest(troops, place) / Sim.RULES.troop.speed));
  }
  return place;
}

/** Is it ours and on its way, with enough of us round it? */
const isSafe = ({ s }: Situation, wagon: Drop) =>
  wagon.capBy === ME && wagon.cap >= 1 && troopsNear(s, ME, placeOf(wagon), 66).length > 7;

/** Goes for wagons: keen is where they will be, with more than whoever walks them, and plain runs after them. */
export function robWagons(situation: Situation, share: number) {
  const { s, isKeen, free } = situation;
  const escort = (wagon: Drop) => troopsNear(s, FOE, placeOf(wagon), 110).length;
  const wagons = s.drops
    .filter((drop) => drop.k === 'wagon' && !isSafe(situation, drop))
    .sort((a, b) => escort(a) - escort(b));
  for (const wagon of wagons) {
    if (!isKeen && s.t < wagon.at) continue;
    const now = placeOf(wagon);
    const distance = nearest(free, now);
    const place = isKeen ? meetingPlace(wagon, free) : now;
    const here = ours(s).filter((troop) => headedAway(troop, place) < 110 || away(troop, now) < 60).length;
    const foes = troopsNear(s, FOE, now, 130).length;
    const wanted = isKeen ? Math.max(10, foes * 1.4 + 4) : 14;
    if (isKeen && foes && free.length + here < wanted) continue;
    if (isKeen && foes > 6 && distance < 260) strike(s, place);
    if (here < wanted) sendMissing(situation, place, wanted - here, share);
  }
}
