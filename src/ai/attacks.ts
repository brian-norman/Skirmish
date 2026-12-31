// Setting out on an attack, and what becomes of it.
//
// An attack under way is an `AttackPlan` (sim/types.ts), plain data in `player.plans`. Troops face whoever they fight, so a blow from the side is
// worth an extra die: a part of a big attack, its wing, goes round first and turns in from there.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { AttackPlan, Player, State, Struct, Troop, TroopId } from '../sim/types.ts';
import { distance, lengthOf } from './places.ts';
import type { Brain, Knowledge, Place } from './types.ts';

/** An attack with fewer troops than this has no wing. */
const FEWEST_WITH_A_WING = 14;
/** Nor has one from so near that there is no time to go round. */
const NEAREST_WITH_A_WING = 260;
/** How far from the building the wing turns in. */
const WING_TURNS_AT = 170;
/** The wing turns in once half of it is this near to that place. */
const WING_IS_THERE = 70;
/** How many times as long as the straight way takes the wing gets before it turns in all the same, and seconds on top. */
const WING_SLACK = 1.3;
const WING_PATIENCE = 2;

/** An attack with fewer left than this is over. */
const FEWEST_IN_AN_ATTACK = 3;
/** It has begun once one of them is this near. */
const ATTACK_BEGINS_AT = 150;
/** Whoever is this near to the building fights them. */
const FOUGHT_WITHIN = 190;
/** They stay, however badly it goes, once so much of the takeover is done: a share. */
const NEARLY_TAKEN = 0.7;

/** Sends troops at a building. If this computer plans its attacks, it remembers this one, and may send a wing round the side. */
export function setOut(s: State, player: Player, brain: Brain, goal: Struct, ids: TroopId[]) {
  Sim.order(s, player.id, ids, goal.x, goal.y);
  if ((!brain.wing && !brain.flee) || goal.o < 0) return;
  const plan: AttackPlan = { to: goal.id, ids, wing: [], at: null, by: 0 };
  player.plans ||= [];
  player.plans.push(plan);
  if (brain.wing && ids.length >= FEWEST_WITH_A_WING) sendWing(s, player, brain, plan, goal);
}

/** Sends a part of an attack round to one side of the building, if there is a dry way there. */
function sendWing(s: State, player: Player, brain: Brain, plan: AttackPlan, goal: Struct) {
  const ids = new Set(plan.ids);
  const troops = s.troops.filter((troop) => ids.has(troop.id));
  // Added up in shares, which rounds otherwise than a sum divided at the end, as in targets.ts.
  const middle: Place = { x: 0, y: 0 };
  for (const troop of troops) {
    middle.x += troop.x / troops.length;
    middle.y += troop.y / troops.length;
  }
  if (distance(middle, goal) < NEAREST_WITH_A_WING) return;
  const from = Sim.atan2(middle.y - goal.y, middle.x - goal.x);
  const side = Sim.rnd(s) < 0.5 ? 1 : -1;
  for (const turn of [side, -side]) {
    // One radian to the left or right of the way they come
    const x = goal.x + Sim.cos(from + turn) * WING_TURNS_AT;
    const y = goal.y + Sim.sin(from + turn) * WING_TURNS_AT;
    if (!canWalkBy(s, middle, { x, y }, goal)) continue;
    plan.wing = troops
      .sort((a, b) => lengthOf(a.x - x, a.y - y) - lengthOf(b.x - x, b.y - y))
      .slice(0, Math.round(troops.length * brain.wing))
      .map((troop) => troop.id);
    plan.at = [Math.round(x), Math.round(y)];
    plan.by = s.t + WING_PATIENCE + (WING_SLACK * lengthOf(middle.x - x, middle.y - y)) / RULES.troop.speed;
    Sim.order(s, player.id, plan.wing, x, y);
    return;
  }
}

/** Whether troops can go from one place to another by way of a third without going round water. */
const canWalkBy = (s: State, from: Place, by: Place, to: Place) =>
  !Sim.offMap(s, by.x, by.y) &&
  !Sim.deep(s, by.x, by.y) &&
  Sim.dryWay(s, by.x, by.y, to.x, to.y) &&
  Sim.dryWay(s, from.x, from.y, by.x, by.y);

/**
 * Looks after the attacks under way: turns wings in, calls off what is lost, and forgets what is over. Returns everyone who is still in a wing,
 * and must not be taken for idle there.
 */
export function followUpAttacks(
  s: State,
  player: Player,
  plans: AttackPlan[],
  brain: Brain,
  view: Pick<Knowledge, 'mine' | 'rivalsNear'>,
): Set<TroopId> {
  const troops = new Map<TroopId, Troop>();
  for (const troop of s.troops) if (troop.o === player.id) troops.set(troop.id, troop);
  const underWay = plans.filter((plan) => followUp(s, player, plan, brain, view, troops));
  player.plans = underWay;
  return new Set(underWay.flatMap((plan) => plan.wing));
}

/** Looks after one attack, and says whether it goes on. `troops`: all that this player has, by their ids. */
function followUp(
  s: State,
  player: Player,
  plan: AttackPlan,
  brain: Brain,
  view: Pick<Knowledge, 'mine' | 'rivalsNear'>,
  troops: Map<TroopId, Troop>,
): boolean {
  const goal = s.structs.find((struct) => struct.id === plan.to);
  plan.ids = plan.ids.filter((id) => troops.has(id));
  const band = plan.ids.flatMap((id) => troops.get(id) ?? []);
  // Won, or as good as wiped out
  if (!goal || band.length < FEWEST_IN_AN_ATTACK || Sim.ally(s, goal.o, player.id)) return false;
  plan.wing = plan.wing.filter((id) => troops.has(id));
  if (plan.wing.length && isWingDue(s, plan, troops)) {
    Sim.order(s, player.id, plan.wing, goal.x, goal.y);
    plan.wing = [];
  }
  if (band.every((troop) => !troop.moving)) return false;
  if (isLost(player, goal, band, brain, view)) {
    // Live to fight another day.
    const home = [...view.mine].sort((a, b) => distance(a, goal) - distance(b, goal))[0];
    if (home) Sim.order(s, player.id, plan.ids, home.x, home.y);
    return false;
  }
  return true;
}

/** Whether it is time for the wing to turn in: half of it is in its place, or it took too long. */
function isWingDue(s: State, plan: AttackPlan, troops: Map<TroopId, Troop>) {
  const { at, by } = plan;
  if (!at) return true; // a wing always has a place to turn in
  const there = plan.wing.filter((id) => {
    const troop = troops.get(id);
    return troop && (!troop.moving || lengthOf(troop.x - at[0], troop.y - at[1]) < WING_IS_THERE);
  });
  return there.length * 2 >= plan.wing.length || s.t > by;
}

/** Whether an attack is a lost cause for someone who breaks those off: it has begun, they are far outnumbered, and the building is not nearly theirs. */
const isLost = (
  player: Player,
  goal: Struct,
  band: Troop[],
  brain: Brain,
  view: Pick<Knowledge, 'rivalsNear'>,
) =>
  !!brain.flee &&
  band.some((troop) => distance(troop, goal) < ATTACK_BEGINS_AT) &&
  view.rivalsNear(goal, FOUGHT_WITHIN) > band.length * brain.flee + 2 &&
  !(goal.capBy === player.id && goal.cap > NEARLY_TAKEN);
