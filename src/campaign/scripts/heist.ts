// How somebody goes after wagons.
import * as Sim from '../../sim.ts';
import { ally, RULES } from '../../sim.ts';
import type { Drop, PlayerId, State, Struct, Troop } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import type { HeistOptions } from '../types.ts';

/** Steps between two looks at the wagons. */
const STEPS_BETWEEN_LOOKS = 45;
/** How many seconds before a wagon lands they begin to care about it. */
const EARLY = 5;
/** How often the guess is made better of where a wagon will be: how long they need depends on where that is. */
const GUESSES = 3;
/** Rivals this near to a wagon are with it, and so are those who have been sent this near to where it will be. */
const RIVALS_NEAR = 170;
const RIVALS_BOUND_FOR = 90;
/** The same for their own side. */
const FRIENDS_NEAR = 80;
const FRIENDS_BOUND_FOR = 110;
/** How many more than the rivals they want to be, when their side has hitched up to the wagon already and when it has not. */
const MARGIN_WHEN_OURS = 3;
const MARGIN = 6;
/** Longer than any map. */
const FURTHEST = 1e9;

type Place = Pick<Troop, 'x' | 'y'>;
const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);

/**
 * Wagons: a band goes for any that nobody of theirs is walking home, to where it will be by the time they get there, but only if they would
 * outnumber whoever is with it.
 */
export function heist(
  s: State,
  owner: PlayerId,
  push: number,
  { keep = 6, cap = 14 + s.day * 5, edge = 1.35 }: HeistOptions = {},
) {
  if (s.n % STEPS_BETWEEN_LOOKS) return;
  const base = baseOf(s, owner);
  if (!base) return;
  for (const drop of s.drops) {
    if (drop.k !== 'wagon' || s.t < drop.at - EARLY) continue;
    const idle = idleTroops(s, owner, base).slice(Math.round(keep));
    if (!idle.length) continue;
    const goal = whereToMeet(drop, idle);
    const wanted = troopsWanted(s, owner, drop, goal, edge);
    if (wanted <= 0 || wanted > idle.length || wanted > cap * push) continue;
    const band = idle
      .sort((a, b) => distance(a, goal) - distance(b, goal) || a.id - b.id)
      .slice(0, wanted + 1);
    Sim.order(
      s,
      owner,
      band.map((troop) => troop.id),
      goal.x,
      goal.y,
    );
  }
}

/** Whoever has nothing to do and is not at a crate or wagon, the nearest to their base first. */
const idleTroops = (s: State, owner: PlayerId, base: Struct): Troop[] =>
  s.troops
    .filter(
      (troop) =>
        troop.o === owner && !troop.moving && !s.drops.some((drop) => distance(troop, drop) < RULES.supply.r),
    )
    .sort((a, b) => distance(a, base) - distance(b, base) || a.id - b.id);

/** Where a wagon will be by the time the nearest of these troops gets there. */
function whereToMeet(wagon: Drop, troops: Troop[]): Place {
  let goal: Place = wagon;
  for (let i = 0; i < GUESSES; i++) {
    const guess = goal;
    const nearest = troops.reduce((least, troop) => Math.min(least, distance(troop, guess)), FURTHEST);
    goal = Sim.whither(wagon, nearest / RULES.troop.speed);
  }
  return goal;
}

/** How many more troops it takes to have a wagon that will be at `goal`: enough for the rivals with it, without those of their side who are there. */
function troopsWanted(s: State, owner: PlayerId, wagon: Drop, goal: Place, edge: number): number {
  const isBoundFor = (troop: Troop, within: number) =>
    troop.moving && lengthOf(troop.tx - goal.x, troop.ty - goal.y) < within;
  const isOurs = wagon.capBy >= 0 && s.t >= wagon.at && ally(s, wagon.capBy, owner);
  const rivals = s.troops.filter(
    (troop) =>
      !ally(s, troop.o, owner) &&
      !Sim.hidden(s, troop, owner) &&
      (distance(troop, wagon) < RIVALS_NEAR || isBoundFor(troop, RIVALS_BOUND_FOR)),
  ).length;
  const friends = s.troops.filter(
    (troop) =>
      ally(s, troop.o, owner) &&
      (distance(troop, wagon) < FRIENDS_NEAR || isBoundFor(troop, FRIENDS_BOUND_FOR)),
  ).length;
  return Math.ceil(rivals * edge) + (isOurs ? MARGIN_WHEN_OURS : MARGIN) - friends;
}
