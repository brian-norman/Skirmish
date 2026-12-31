// The missions in which everyone goes for one place: a hilltop, a bridge and a palace.
import * as Sim from '../../../src/sim.ts';
import type { Point, State, Troop } from '../../../src/sim/types.ts';
import {
  away,
  build,
  claim,
  FOE,
  isNotTaking,
  ME,
  placeOf,
  send,
  strike,
  troopsNear,
  type Situation,
} from './hands.ts';

/** What to march on. */
interface Goal {
  place: Point;
  /** With how many. */
  need: number;
  /** Where a keen player gathers first, to come in from the side. */
  gatherAt?: Point | undefined;
  /** Who may go. */
  crew: Troop[];
  /** Where an airstrike goes, if not at the place itself. */
  target?: Point;
}

const HILLTOP: Point = [800, 550];

/** The hilltop, which a keen player also builds on. */
export function hill({ s, isKeen }: Situation, crew: Troop[]): Goal {
  const need = troopsNear(s, FOE, HILLTOP, 130).length * 1.5 + 6;
  if (isKeen && troopsNear(s, ME, HILLTOP, 90).length > 8) build(s, 'castle', HILLTOP);
  return { place: HILLTOP, need, gatherAt: [800, 330], crew };
}

const NEAR_END: Point = [700, 525];
const FAR_END: Point = [1015, 525];

/** Does the player hold the building at this place? */
const isOurs = (s: State, [x]: Point) => s.structs.some((struct) => struct.o === ME && struct.x === x);

/** The two ends of the bridge. Plain takes the near one first, keen the far one. */
export function bridge({ s, isKeen }: Situation, crew: Troop[]): Goal {
  const hasNear = isOurs(s, NEAR_END);
  const hasFar = isOurs(s, FAR_END);
  const isGoingFar = isKeen ? !hasFar : hasNear;
  let guards: Troop[] = [];
  if (hasNear || hasFar) guards = troopsNear(s, ME, hasNear ? NEAR_END : FAR_END, 100).slice(0, 9);
  return {
    place: isGoingFar ? FAR_END : NEAR_END,
    need: isKeen ? 26 : 24,
    gatherAt: isGoingFar ? [1040, 240] : undefined,
    crew: crew.filter((troop) => !guards.includes(troop)),
  };
}

const PALACE: Point = [1480, 540];

/** The barracks round the palace, one after the other, and then the palace with everyone there is room for. */
export function masterpiece({ s, isKeen }: Situation, crew: Troop[]): Goal | null {
  const outpost = s.structs.find(
    (struct) => struct.o === FOE && struct.k === 'barracks' && away(struct, PALACE) > 300,
  );
  if (outpost) return { place: placeOf(outpost), need: 26, crew };
  if (s.day < 4) return null;
  return {
    place: PALACE,
    need: isKeen ? Math.min(Sim.housing(s, ME) * 0.92, 95) : 55,
    gatherAt: isKeen ? [1200, 700] : undefined,
    crew,
    target: isKeen ? [PALACE[0], PALACE[1] + 60] : PALACE,
  };
}

/** Free posts first. Then everyone goes for the goal at once, as soon as there are enough. */
export function goForGoal(
  situation: Situation,
  chooseGoal: (situation: Situation, crew: Troop[]) => Goal | null,
) {
  const { s, isKeen, free, post } = situation;
  if (claim(s, free, post)) return;
  const goal = chooseGoal(situation, free.filter(isNotTaking(s)));
  if (!goal) return;
  const { place, need, gatherAt, target = place } = goal;
  const there = goal.crew.filter((troop) => away(troop, place) < 60);
  const crew = goal.crew.filter((troop) => !there.includes(troop));
  const strikeFirst = () => {
    if (s.players[ME].inv.strike) strike(s, target);
  };

  if (isKeen && gatherAt) {
    const gathered = crew.filter((troop) => away(troop, gatherAt) < 110);
    if (gathered.length >= need) {
      strikeFirst();
      send(s, gathered, place);
    } else if (crew.length + there.length >= need) {
      send(
        s,
        crew.filter((troop) => !gathered.includes(troop)),
        gatherAt,
      );
    }
    return;
  }
  if (crew.length >= (there.length > 8 ? 4 : need)) {
    strikeFirst();
    send(s, crew, place);
  }
}
