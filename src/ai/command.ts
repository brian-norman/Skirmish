// The orders that the computer gives its troops each time it thinks, the most urgent first.
import * as Sim from '../sim.ts';
import type { Player, State, Struct } from '../sim/types.ts';
import { followUpAttacks } from './attacks.ts';
import { goForCrates } from './crates.ts';
import { defendBuildings, guardBases, guardOutposts, helpTeammates } from './guards.ts';
import { AT_POST, freeTroops, lookAround } from './outlook.ts';
import { lengthOf, nearestCircle } from './places.ts';
import { attack, FEWEST_TO_ACT, hasSeveralRivals } from './targets.ts';
import { raidOutposts } from './temper-orders.ts';
import type { Brain, Outlook } from './types.ts';

/** A player with less than this share of the strongest one's strength is far behind. */
const FAR_BEHIND = 0.6;
/** It hides troops in a forest only with this many free, */
const FEWEST_TO_HIDE = 14;
/** this many at a time, */
const AMBUSH = 8;
/** and not further from its buildings than this. */
const AMBUSH_WITHIN = 420;

/**
 * Gives a computer's troops their orders. `view.free` is who has nothing to do yet: whatever comes first takes whom it wants out of it, so each line
 * here has only those whom the ones above it have left.
 */
export function giveOrders(s: State, player: Player, brain: Brain) {
  const view = lookAround(s, player, brain);
  const inWings = player.plans?.length ? followUpAttacks(s, player, player.plans, brain, view) : null;
  if (brain.grudge > 1) noticeThieves(s, player, view.mine);
  view.free = freeTroops(s, player, view.others, inWings);

  defendBuildings(s, player, brain, view);
  helpTeammates(s, player, brain, view);
  brain.first?.(s, player, brain, view);

  const strengths = s.players.map((other) => (other.alive ? Sim.strength(s, other.id) : 0));
  const isFarBehind = strengths[player.id] < FAR_BEHIND * Math.max(...strengths);
  if (isFarBehind) goForCrates(s, player, brain, view); // nothing to lose, not even a guard
  guardBases(brain, view);
  // In a duel they are better at the front.
  if (brain.keep && hasSeveralRivals(s, player)) guardOutposts(s, player, brain.keep, view);
  if (view.free.length < FEWEST_TO_ACT) return;
  if (!isFarBehind) goForCrates(s, player, brain, view);

  if (brain.stay || view.free.length < FEWEST_TO_ACT) return;
  brain.act?.(s, player, brain, view);
  // Not in the endgame, or wars may never end: it is time for the bases.
  if (brain.raids && s.final === null) raidOutposts(s, player, brain, brain.raids, view);
  if (view.free.length < FEWEST_TO_ACT) return;
  layAmbush(s, player, brain, view);
  attack(s, player, brain, view, strengths);
}

/** Whoever took something of ours will hear from us. */
function noticeThieves(s: State, player: Player, mine: Struct[]) {
  for (const id of player.had || []) {
    const struct = s.structs.find((candidate) => candidate.id === id);
    if (struct && struct.o >= 0 && !Sim.ally(s, struct.o, player.id)) player.grudge = struct.o;
  }
  player.had = mine.map((struct) => struct.id);
}

/** Now and then it lies in wait, in the trees nearest home where it has nobody yet. */
function layAmbush(s: State, player: Player, brain: Brain, view: Outlook) {
  if (!brain.lurk || view.free.length < FEWEST_TO_HIDE || !s.woods.length) return;
  if (Sim.rnd(s) >= brain.lurk) return;
  const empty = s.woods.filter(
    ([x, y]) =>
      !s.troops.some((troop) => troop.o === player.id && lengthOf(troop.tx - x, troop.ty - y) < AT_POST),
  );
  const forest = nearestCircle(empty, view.mine, AMBUSH_WITHIN);
  if (!forest) return;
  const [x, y] = forest;
  Sim.order(s, player.id, view.takeClosest({ x, y }, AMBUSH), x, y);
}
