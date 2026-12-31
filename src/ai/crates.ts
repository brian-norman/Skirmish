// Going for crates and wagons.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Drop, Player, State, Struct, Troop, TroopId } from '../sim/types.ts';
import { USUAL_REACH } from './levels.ts';
import { AT_POST } from './outlook.ts';
import { distance, distanceFromGoal } from './places.ts';
import type { Brain, CrateView, Outlook, Place } from './types.ts';

/** How many of its own and its team's troops are in the ring of a drop, or will be. */
const countInRing = (s: State, drop: Drop, view: CrateView) =>
  s.troops.filter((troop) => !view.isRival(troop) && distanceFromGoal(troop, drop) < Sim.ringOf(drop)).length;

/** A crate is worth a squad, if one can get there with a fair chance. */
export function goForCrates(s: State, player: Player, brain: Brain, view: Outlook) {
  for (const drop of s.drops) {
    if (drop.own === player.id) continue;
    if (drop.k === 'siege') goForSiegeCrate(s, player, brain, drop, view);
    else if (drop.k === 'wagon') goForWagon(s, player, brain, drop, view);
    else goForCrate(s, player, brain, drop, view);
  }
}

/** Whoever gets this one probably wins, so send half of everyone, and more if that is not enough. */
function goForSiegeCrate(s: State, player: Player, brain: Brain, crate: Drop, view: Outlook) {
  const wanted = Math.ceil(view.rivalsAfter(crate, 220) * 1.2) + 10 - countInRing(s, crate, view);
  const enough = brain.tally ? wanted : Math.min(wanted, 8);
  if (wanted > 0 && view.free.length >= enough && Sim.rnd(s) < brain.loot) {
    const count = Math.max(wanted, Math.ceil(view.free.length / 2));
    Sim.order(s, player.id, view.takeClosest(crate, count), crate.x, crate.y);
  }
}

/** Sends a squad to an ordinary crate, unless somebody of its side is going there already. */
function goForCrate(s: State, player: Player, brain: Brain, crate: Drop, view: Outlook) {
  if (Sim.rnd(s) > brain.loot) return;
  if (s.troops.some((troop) => !view.isRival(troop) && distanceFromGoal(troop, crate) < 60)) return;
  const wanted = Math.ceil(view.rivalsAfter(crate, 160) * Math.min(1.2, brain.nerve)) + 5;
  if (view.free.length < wanted || distanceToFirst(view.free, crate) >= (brain.reach || USUAL_REACH)) return;
  Sim.order(s, player.id, view.takeClosest(crate, wanted + 2), crate.x, crate.y);
}

/** How long the first of these has to walk to a place. 1e9 when there are none. */
function distanceToFirst(troops: Troop[], place: Place) {
  let least = 1e9;
  for (const troop of troops) least = Math.min(least, distance(troop, place));
  return least;
}

/**
 * A wagon: go for one nobody has, see ours home when rivals are about, and head off a rival's where it will be by the time we get there.
 */
function goForWagon(s: State, player: Player, brain: Brain, wagon: Drop, view: CrateView) {
  const taken = wagon.capBy >= 0 && s.t >= wagon.at;
  const ours = taken && Sim.ally(s, wagon.capBy, player.id);
  if (Sim.rnd(s) > brain.loot * wagonAppeal(brain, taken, ours) || !view.free.length) return;
  let meeting: Place = wagon;
  if (taken) {
    // The later they get there the further it has gone, so guess, and guess again from there.
    for (let i = 0; i < 3; i++) {
      meeting = Sim.whither(wagon, distanceToFirst(view.free, meeting) / RULES.troop.speed);
    }
  }
  if (distanceToFirst(view.free, meeting) > (brain.reach || USUAL_REACH)) return;
  const there = s.troops.filter(
    (troop) =>
      !view.isRival(troop) &&
      ((distance(troop, wagon) < 80 && !troop.moving) ||
        (troop.moving && distanceFromGoal(troop, meeting) < 110)),
  ).length;
  const rivals = Math.ceil(view.rivalsAfter(wagon, 170) * Math.min(1.3, brain.nerve));
  const wanted = rivals + (ours ? 4 : 6) - there;
  if (wanted > (ours ? 0 : 3) && view.free.length >= (ours ? 1 : wanted)) {
    Sim.order(s, player.id, view.takeClosest(meeting, wanted + 1), meeting.x, meeting.y);
  }
}

/** How many times as keen as usual it is on a wagon: on one of its own side, one that a rival walks home, or one that nobody has. */
function wagonAppeal(brain: Brain, taken: boolean, ours: boolean) {
  if (ours) return 1;
  return taken ? (brain.rob ?? 1) : (brain.haul ?? 1);
}

/** From how far away whoever is marching past turns round for a crate. */
const TURNS_ROUND_WITHIN = 700;
/** A crate is worth setting out for with this many, even if that is not as many as it wants. */
const WORTH_A_TRY = 9;

/**
 * The looter sets out as soon as a crate is announced, before it looks after anything but a building under attack. Whoever is marching past turns
 * round for it too, but for those on their way home, to another crate, or busy taking a building.
 */
export function rushForCrates(s: State, player: Player, brain: Brain, view: CrateView) {
  if (!s.drops.length) return;
  let passing = marchersWhoCanTurn(s, player);
  for (const drop of s.drops) {
    if (drop.k === 'wagon') {
      goForWagon(s, player, { ...brain, loot: 1, nerve: 1.4 }, drop, view);
      continue;
    }
    const wanted = wantedForRush(s, player, drop, view);
    const within = [...view.free, ...passing.filter((troop) => distance(troop, drop) < TURNS_ROUND_WITHIN)];
    const enough = drop.k === 'siege' || brain.tally ? wanted : Math.min(wanted, WORTH_A_TRY);
    if (wanted <= 0 || within.length < enough) continue;
    const squad = new Set(
      within
        .sort((a, b) => distance(a, drop) - distance(b, drop))
        .slice(0, wanted)
        .map((troop) => troop.id),
    );
    // They have something to do now, so they leave the free hands, for everyone who shares this list.
    const left = view.free.filter((troop) => !squad.has(troop.id));
    view.free.splice(0, view.free.length, ...left);
    passing = passing.filter((troop) => !squad.has(troop.id));
    leaveAttacks(player, squad);
    Sim.order(s, player.id, [...squad], drop.x, drop.y);
  }
}

/** Its troops on the march that are neither on their way home or to a crate, nor at a building that it is taking. */
function marchersWhoCanTurn(s: State, player: Player): Troop[] {
  const mine = s.structs.filter((struct) => struct.o === player.id);
  const taking = s.structs.filter((struct) => struct.capBy === player.id);
  const isGoingTo = (troop: Troop, places: Place[], radius: number) =>
    places.some((place) => distanceFromGoal(troop, place) < radius);
  const isBusy = (troop: Troop, buildings: Struct[]) =>
    buildings.some((struct) => distance(troop, struct) < 120);
  return s.troops.filter(
    (troop) =>
      troop.o === player.id &&
      troop.moving &&
      !isGoingTo(troop, mine, AT_POST) &&
      !isGoingTo(troop, s.drops, 95) &&
      !isBusy(troop, taking),
  );
}

/** How many more a looter wants at a crate: more than the rivals who are after it, and for a siege crate half of its free hands to begin with. */
function wantedForRush(s: State, player: Player, drop: Drop, view: CrateView) {
  const there = s.troops.filter(
    (troop) => troop.o === player.id && distanceFromGoal(troop, drop) < Sim.ringOf(drop),
  ).length;
  const half = drop.k === 'siege' && !there ? Math.floor(view.free.length / 2) : 0;
  return Math.max(half, Math.ceil(view.rivalsAfter(drop, 200) * 1.4) + 9 - there);
}

/** Takes these out of whatever attack they were part of. */
function leaveAttacks(player: Player, squad: Set<TroopId>) {
  for (const plan of player.plans || []) {
    plan.ids = plan.ids.filter((id) => !squad.has(id));
    plan.wing = plan.wing.filter((id) => !squad.has(id));
  }
}
