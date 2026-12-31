// Choosing what to attack, and with how many.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Player, PlayerId, State, Struct, StructKind, Troop } from '../sim/types.ts';
import { setOut } from './attacks.ts';
import { DEFENDERS_WITHIN, siegeDiscount } from './outlook.ts';
import { distance, distanceFromGoal } from './places.ts';
import type { Brain, Outlook, Place } from './types.ts';

/** With fewer free troops than this there is nothing to attack with. */
export const FEWEST_TO_ACT = 4;
/** Whoever is going to within so much of a building attacks it. */
export const ATTACKS_WITHIN = 60;

/** Its houses are full from this share on, and it can spare those who fall. */
const FULL_FROM = 0.9;
/** With full houses it also goes for more than it can beat, with more free troops than this. */
const FREE_TO_SPEND = 20;
/** Someone this many times as strong as the next is a runaway leader, */
const RUNAWAY = 1.3;
/** and everyone fancies their buildings this many times as much. */
const LEADER_APPEAL = 1.8;
/** Nobody is a runaway leader. Not -1, which is the owner of the grey buildings. */
const NO_LEADER = -9;
/** It goes for a base once it has this many times as many troops as whoever lives there. */
const CLEARLY_STRONGER = 1.25;

/** How things stand when it looks for something to attack. */
interface Standing {
  /** The middle of its free troops, where an attack sets out from. */
  from: Place;
  /** How many troops everyone has, by player. */
  troopCounts: number[];
  /** Its houses are full. */
  isFull: boolean;
  /** How many troops it needs at home before it marches on a rival. */
  fewestToMarch: number;
  /** The runaway leader, or `NO_LEADER`. */
  leader: PlayerId;
}

/** What to attack, and with how many troops. */
interface Target {
  goal: Struct;
  count: number;
}

/** Whether rivals are on several sides, so that there is a third who gains when two fight. */
export function hasSeveralRivals(s: State, player: Player) {
  const rivals = s.players.filter((other) => other.alive && !Sim.ally(s, other.id, player.id));
  return rivals.some((other) => !Sim.ally(s, other.id, rivals[0].id));
}

/** Starts as many attacks as its level allows and it has troops for. `strengths`: how strong everyone is, by player. */
export function attack(s: State, player: Player, brain: Brain, view: Outlook, strengths: number[]) {
  const troopCounts = s.players.map((other) => Sim.troopCount(s, other.id));
  const housing = Sim.housing(s, player.id);
  const standing: Standing = {
    from: middleOf(view.free),
    troopCounts,
    isFull: troopCounts[player.id] >= housing * FULL_FROM,
    // In a duel waiting only helps the other.
    fewestToMarch: hasSeveralRivals(s, player) ? housing * (brain.mass || 0) : 0,
    leader: runawayLeader(s, player, strengths),
  };
  for (let front = 0; front < brain.fronts && view.free.length >= FEWEST_TO_ACT; front++) {
    const target = bestTarget(s, player, brain, view, standing);
    if (!target) break;
    setOut(s, player, brain, target.goal, view.takeClosest(target.goal, Math.ceil(target.count)));
  }
}

/** The middle of where these are. */
const middleOf = (troops: Troop[]): Place => ({
  x: troops.reduce((sum, troop) => sum + troop.x, 0) / troops.length,
  y: troops.reduce((sum, troop) => sum + troop.y, 0) / troops.length,
});

/** Everyone gangs up on a runaway leader: whoever wears the crown, or is much stronger than the next. */
function runawayLeader(s: State, player: Player, strengths: number[]): PlayerId {
  if (s.crown >= 0 && s.crown !== player.id) return s.crown;
  const [first, second] = [...strengths].sort((a, b) => b - a);
  return first > second * RUNAWAY && first !== strengths[player.id] ? strengths.indexOf(first) : NO_LEADER;
}

/** What it fancies most of all that it could take now, or null when there is nothing. */
function bestTarget(
  s: State,
  player: Player,
  brain: Brain,
  view: Outlook,
  standing: Standing,
): Target | null {
  let best: Target | null = null;
  let highest = 0;
  const marching = s.troops.filter((troop) => troop.o === player.id && troop.moving);
  for (const goal of view.others) {
    if (isOffLimits(s, player, brain, goal, view, standing)) continue;
    if (marching.some((troop) => distanceFromGoal(troop, goal) < ATTACKS_WITHIN)) continue;
    const defenders = view.rivalsNear(goal, DEFENDERS_WITHIN);
    const wanted = troopsToTake(s, player, brain, goal, defenders, view, standing);
    if (wanted === null) continue;
    // Chance is drawn for every building that it could take, and for no other.
    const score =
      (appeal(player, brain, goal, view, standing) * (0.7 + Sim.rnd(s) * 0.6)) /
      (distance(goal, standing.from) + 260) /
      (1 + defenders * 0.04 * (brain.sly || 1));
    if (score > highest) {
      highest = score;
      const count = goal.o < 0 ? wanted + 2 : Math.max(wanted * 1.3, view.free.length * brain.share);
      best = { goal, count };
    }
  }
  return best;
}

/** Whether there is a reason to leave a building alone, however weak it is. */
function isOffLimits(
  s: State,
  player: Player,
  brain: Brain,
  goal: Struct,
  view: Outlook,
  standing: Standing,
) {
  if (goal.o < 0) {
    // A teammate is already taking it.
    return goal.capBy >= 0 && goal.capBy !== player.id && Sim.ally(s, goal.capBy, player.id);
  }
  if (s.t < brain.firstRaid * RULES.daySeconds) return true;
  const isGathering = standing.troopCounts[player.id] < standing.fewestToMarch;
  return isGathering && s.final === null && !view.sieging;
}

/** How many troops it takes to take a building, or null if that is more than it has free, and it cannot afford to lose them. */
function troopsToTake(
  s: State,
  player: Player,
  brain: Brain,
  goal: Struct,
  defenders: number,
  view: Outlook,
  standing: Standing,
): number | null {
  const free = view.free.length;
  // With full houses it may as well throw them at whoever has fewer. Nobody is behind a grey building, so there it never does.
  const canSpend =
    standing.isFull &&
    !!brain.share &&
    free > FREE_TO_SPEND &&
    standing.troopCounts[player.id] > standing.troopCounts[goal.o];
  // Not worth counting walls
  if (defenders * brain.nerve * siegeDiscount(view) + 4 > free && !canSpend) return null;
  const walls = s.walls.filter(
    (wall) => view.isRival(wall) && Sim.cross(standing.from.x, standing.from.y, goal.x, goal.y, wall),
  ).length;
  const wanted = view.wantedFor(goal, defenders) + walls * (view.sieging ? 0.5 : 2);
  return free < wanted && !canSpend ? null : wanted;
}

/** How much it would like to have a building, chance and distance aside. */
function appeal(player: Player, brain: Brain, goal: Struct, view: Outlook, standing: Standing) {
  const { troopCounts, leader } = standing;
  const isGrey = goal.o < 0;
  const ahead = isGrey ? 1 : troopCounts[player.id] / (troopCounts[goal.o] + 8);
  // Go for the throat once clearly stronger; otherwise nibble at outposts.
  const worth: Record<StructKind, number> = {
    base: view.sieging || ahead > CLEARLY_STRONGER ? 5 : 1.4,
    barracks: 1.5,
    castle: 0.9,
  };
  return (
    worth[goal.k] *
    (brain.likes?.[isGrey ? 'grey' : goal.k] || 1) *
    (!isGrey && goal.o === player.grudge ? brain.grudge : 1) *
    (goal.o === leader ? LEADER_APPEAL : 1)
  );
}
