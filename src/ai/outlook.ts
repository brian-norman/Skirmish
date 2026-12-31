// What a computer knows when it gives orders: who is where, and which of its troops have nothing better to do.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Player, State, Struct, Troop, TroopId } from '../sim/types.ts';
import { distance, isBoundFor } from './places.ts';
import type { Brain, Outlook, Place } from './types.ts';

/** Whoever is within so much of a building defends it. */
export const DEFENDERS_WITHIN = 170;
/** Whoever is going to within so much of a building or crate is going there. */
export const AT_POST = 90;

/** How many times as many troops it takes against an extra die, and with siege power. */
const AGAINST_AN_EXTRA_DIE = 1.5;
const WITH_SIEGE_POWER = 0.75;

/** How likely those in a forest are to be left there each time it thinks: a share. */
const LIES_IN_WAIT = 0.9;

/** How many times as many troops it takes with siege power, or once as many without. */
export const siegeDiscount = (view: Pick<Outlook, 'sieging'>) => (view.sieging ? WITH_SIEGE_POWER : 1);

/** Looks round before the orders are given. `free` is empty: `freeTroops` fills it. */
export function lookAround(s: State, player: Player, brain: Brain): Outlook {
  const isRival: Outlook['isRival'] = (thing) => !Sim.ally(s, thing.o, player.id);
  const seen = s.troops.filter((troop) => !Sim.hidden(s, troop, player.id));
  const rivals = seen.filter(isRival);
  const view: Outlook = {
    free: [],
    seen,
    mine: s.structs.filter((struct) => struct.o === player.id),
    others: s.structs.filter(isRival),
    sieging: Sim.sieging(s, player.id),
    isRival,
    rivalsNear: (place, radius) => countNear(rivals, place, radius),
    rivalsAfter: (drop, radius) => {
      let count = 0;
      for (const rival of rivals) {
        if (distance(rival, drop) < radius || (brain.tally && isBoundFor(rival, drop, AT_POST))) count++;
      }
      return count;
    },
    takeClosest: (place, count) => takeClosest(view.free, place, count),
    wantedFor: (goal, defenders = view.rivalsNear(goal, DEFENDERS_WITHIN)) =>
      Math.ceil(defenders * brain.nerve * (hardness(s, goal) * siegeDiscount(view))) + 4,
  };
  return view;
}

/** How many of these are within `radius` of a place. */
function countNear(troops: Troop[], { x, y }: Place, radius: number) {
  let count = 0;
  const square = radius * radius;
  for (let i = 0; i < troops.length; i++) {
    const dx = troops[i].x - x;
    const dy = troops[i].y - y;
    if (dx * dx + dy * dy < square) count++;
  }
  return count;
}

/** Takes the nearest to a place out of a list. The others stay in it, sorted by how far they are. */
function takeClosest(free: Troop[], place: Place, count: number): TroopId[] {
  free.sort((a, b) => distance(a, place) - distance(b, place));
  return free.splice(0, count).map((troop) => troop.id);
}

/** How many times as many troops a building takes because those who defend it roll an extra die. */
function hardness(s: State, goal: Struct) {
  const nearCastle = s.structs.some(
    (castle) =>
      castle.k === 'castle' &&
      castle.o >= 0 &&
      Sim.ally(s, castle.o, goal.o) &&
      distance(castle, goal) < RULES.castle.aura,
  );
  const lastStand = goal.k === 'base' && goal.o >= 0 && s.players[goal.o].stand;
  return nearCastle || lastStand || Sim.height(s, goal.x, goal.y) > 0 ? AGAINST_AN_EXTRA_DIE : 1;
}

/**
 * Its free hands: standing still, and not busy taking a building or opening a crate. `inWings`: those who are on their way round to the side of
 * something, and wait there for the others.
 */
export function freeTroops(
  s: State,
  player: Player,
  others: Struct[],
  inWings: Set<TroopId> | null,
): Troop[] {
  const free = s.troops.filter(
    (troop) =>
      troop.o === player.id &&
      !troop.moving &&
      !inWings?.has(troop.id) &&
      !others.some(
        (struct) => struct.capBy === player.id && distance(struct, troop) < RULES[struct.k].attackRadius,
      ) &&
      !s.drops.some((drop) => distance(drop, troop) < Sim.ringOf(drop)),
  );
  // Whoever lies in wait stays there a while.
  return Sim.rnd(s) < LIES_IN_WAIT ? free.filter((troop) => troop.land !== Sim.WOOD) : free;
}
