// Orders that only some tempers give: the squads of the raider, the camp of the warlord and the ambushes of the prowler.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Circle, Player, State, Troop } from '../sim/types.ts';
import { setOut } from './attacks.ts';
import { DEFENDERS_WITHIN } from './outlook.ts';
import {
  distance,
  distanceToNearest,
  isBoundFor,
  lengthOf,
  nearestRivalBase,
  nearestTo,
  rivalBases,
} from './places.ts';
import { ATTACKS_WITHIN } from './targets.ts';
import type { Brain, Knowledge, Place } from './types.ts';

/** With more rivals there than this an outpost is well guarded. */
const MOST_GUARDS_TO_RAID = 6;
/** A squad goes no further than this. */
const RAID_WITHIN = 1000;

/**
 * The raider sends a squad to every rival outpost hardly anyone is watching, the nearest first, until `most` attacks are under way.
 */
export function raidOutposts(s: State, player: Player, brain: Brain, most: number, view: Knowledge) {
  if (s.t < brain.firstRaid * RULES.daySeconds) return;
  const badlyGuarded = view.others
    .filter((struct) => struct.o >= 0 && struct.k !== 'base')
    .map((outpost) => ({
      outpost,
      guards: view.rivalsNear(outpost, DEFENDERS_WITHIN),
      away: distanceToNearest(view.mine, outpost),
    }))
    .filter(({ guards, away }) => guards <= MOST_GUARDS_TO_RAID && away < RAID_WITHIN)
    .sort((a, b) => a.away - b.away);
  let raids = (player.plans || []).length;
  for (const { outpost, guards } of badlyGuarded) {
    // An outpost that somebody is on their way to already counts too.
    if (raids >= most) return;
    raids++;
    const squad = Math.ceil(guards * 1.3) + 4;
    if (view.free.length < squad) return;
    if (s.troops.some((troop) => troop.o === player.id && isBoundFor(troop, outpost, ATTACKS_WITHIN))) {
      continue;
    }
    setOut(s, player, brain, outpost, view.takeClosest(outpost, squad));
  }
}

/** The camp is no more than this far from the base that it is there for. */
const CAMP_WITHIN = 560;
/** Whoever is further than this from the middle of the camp is not there. */
const CAMP_RADIUS = 130;
/** The camp waits for so many times what the base takes. */
const TIMES_ENOUGH = 2;
/** Fewer than this are not worth calling to the camp. */
const FEWEST_TO_CALL = 4;

/**
 * The warlord keeps half its army at the camp, and storms the base next to it with everyone once it has twice what that takes. Against a last
 * rival waiting only helps the other.
 */
export function gatherAtCamp(s: State, player: Player, brain: Brain, view: Knowledge) {
  if (rivalBases(s, player).length < 2) return;
  const home = view.mine.find((struct) => struct.k === 'base') || view.mine[0];
  const goal = nearestRivalBase(s, player, home);
  if (!goal) return;
  const outposts = view.mine.filter((struct) => struct.k !== 'base');
  const camp = nearestTo(outposts, goal);
  if (!camp || distance(camp, goal) > CAMP_WITHIN) return;
  const free = view.free.length;
  if (free >= view.wantedFor(goal) * TIMES_ENOUGH) {
    setOut(s, player, brain, goal, view.takeClosest(goal, free));
    return;
  }
  const isAway = (troop: Troop) => distance(troop, camp) > CAMP_RADIUS;
  if (view.free.filter(isAway).length < FEWEST_TO_CALL) return;
  // Whoever is there already counts among the half, and stays.
  const half = new Set(view.takeClosest(camp, Math.ceil(free * 0.5)));
  const called = s.troops.filter((troop) => half.has(troop.id) && isAway(troop));
  Sim.order(
    s,
    player.id,
    called.map((troop) => troop.id),
    camp.x,
    camp.y,
  );
}

/** Fewer than this in a forest do nothing. */
const FEWEST_IN_AMBUSH = 5;
/** They leave a forest for a building this near to it. */
const STRIKES_WITHIN = 430;
/** A forest is worth lying in with a rival's building this near to it. */
const LAIR_WITHIN = 330;
/** It moves to another forest with this many free, and takes this share of them. */
const FEWEST_TO_MOVE = 8;
const SHARE_THAT_MOVES = 0.7;

/**
 * The prowler goes from forest to forest: whoever passes one is ambushed, and it sets out from under the trees once there are enough for something
 * near.
 */
export function strikeFromForests(s: State, player: Player, brain: Brain, view: Knowledge) {
  if (!s.woods.length) return;
  const lurking = s.troops.filter(
    (troop) => troop.o === player.id && !troop.moving && troop.land === Sim.WOOD,
  );
  if (s.woods.some((forest) => strikeFrom(s, player, brain, forest, lurking, view))) return;
  const lair = bestLair(s, view);
  if (!lair || view.free.length < FEWEST_TO_MOVE) return;
  const count = Math.ceil(view.free.length * SHARE_THAT_MOVES);
  Sim.order(s, player.id, view.takeClosest(lair, count), lair.x, lair.y);
}

/** Has those in one forest fall on whoever passes it, or on a building nearby. Says whether they did. */
function strikeFrom(
  s: State,
  player: Player,
  brain: Brain,
  [x, y, radius]: Circle,
  lurking: Troop[],
  view: Knowledge,
): boolean {
  const forest = { x, y };
  const ambush = lurking.filter((troop) => distance(troop, forest) < radius + 30);
  if (ambush.length < FEWEST_IN_AMBUSH) return false;
  const ids = ambush.map((troop) => troop.id);
  const prey = s.troops.find(
    (troop) =>
      view.isRival(troop) &&
      troop.moving &&
      distance(troop, forest) < radius + 110 &&
      !Sim.hidden(s, troop, player.id),
  );
  if (prey && ambush.length >= view.rivalsNear(prey, 70)) {
    Sim.order(s, player.id, ids, prey.x, prey.y);
    return true;
  }
  const withinReach = view.others.filter(
    (struct) => distance(struct, forest) < STRIKES_WITHIN && ambush.length >= view.wantedFor(struct),
  );
  const goal = nearestTo(withinReach, forest);
  if (!goal) return false;
  setOut(s, player, brain, goal, ids);
  return true;
}

/** The forest nearest to a rival's building, and not too far from its own, or null when there is none to lie in. */
function bestLair(s: State, view: Knowledge): Place | null {
  let best: Place | null = null;
  let least = 1e9;
  for (const [x, y] of s.woods) {
    for (const struct of view.others) {
      const toRival = lengthOf(struct.x - x, struct.y - y);
      if (toRival > LAIR_WITHIN || struct.o < 0) continue;
      const cost = toRival + distanceToNearest(view.mine, { x, y }) * 0.6;
      if (cost < least) {
        least = cost;
        best = { x, y };
      }
    }
  }
  return best;
}
