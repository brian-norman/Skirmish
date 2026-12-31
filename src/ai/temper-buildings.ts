// How some tempers build: the warlord, the warden and the engineer.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Player, State, Struct } from '../sim/types.ts';
import { distance, lengthOf, nearestRivalBase, nearestTo, rivalBases, TAU } from './places.ts';
import type { Brain, Place } from './types.ts';

/** How often it tries to find room for a building near where it wants it, each time a little further off. */
const TRIES = 12;

/** The camp stays this many times as far from a last rival. */
const CAUTION_IN_A_DUEL = 1.5;
/** The camp is at least this share of the way there. */
const LEAST_WAY_TO_CAMP = 0.3;

/**
 * The warlord's barracks go up as close to the nearest rival base as is safe: not so close to a last rival, who has nobody else to watch.
 */
export function buildCamp(s: State, player: Player, brain: Brain, mine: Struct[]) {
  const home = mine.find((struct) => struct.k === 'base') || mine[0];
  const goal = nearestRivalBase(s, player, home);
  if (!goal || !player.inv.barracks) return;
  const caution = rivalBases(s, player).length > 1 ? 1 : CAUTION_IN_A_DUEL;
  const gap = brain.near! * caution; // whoever builds a camp says how near
  const share = Math.max(LEAST_WAY_TO_CAMP, 1 - gap / distance(goal, home));
  const x = home.x + (goal.x - home.x) * share;
  const y = home.y + (goal.y - home.y) * share;
  for (let i = 0; i < TRIES && player.inv.barracks > 0; i++) {
    const angle = Sim.rnd(s) * TAU;
    const radius = 18 * i;
    Sim.place(s, player.id, 'barracks', x + Sim.cos(angle) * radius, y + Sim.sin(angle) * radius);
  }
}

/** A ring has so many pieces of wall, */
const RING_PIECES = 10;
/** is this far from the building, */
const RING_RADIUS = 58;
/** and is not begun with fewer pieces than this. */
const FEWEST_FOR_A_RING = 6;
/** As long as this many stand it needs no mending. */
const RING_HOLDS_WITH = 7;
/** A piece of wall whose middle is this near to the ring is part of it. */
const RING_WIDTH = 14;

/** The warden puts a ring of walls round each outpost, those nearest a rival first. */
export function wallInOutposts(s: State, player: Player, _brain: Brain, mine: Struct[]) {
  if (player.inv.wall < FEWEST_FOR_A_RING) return;
  const open = mine.filter((struct) => struct.k !== 'base' && countRing(s, player, struct) < RING_HOLDS_WITH);
  let outpost: Struct | null = null;
  let least = 1e9;
  for (const candidate of open) {
    const rival = nearestRivalBase(s, player, candidate);
    const away = rival ? distance(rival, candidate) : 1e8; // without rivals any will do
    if (away < least) {
      least = away;
      outpost = candidate;
    }
  }
  if (!outpost) return;
  for (let i = 0; i < RING_PIECES; i++) {
    Sim.placeWall(s, player.id, {
      x1: outpost.x + Sim.cos((i * TAU) / RING_PIECES) * RING_RADIUS,
      y1: outpost.y + Sim.sin((i * TAU) / RING_PIECES) * RING_RADIUS,
      x2: outpost.x + Sim.cos(((i + 1) * TAU) / RING_PIECES) * RING_RADIUS,
      y2: outpost.y + Sim.sin(((i + 1) * TAU) / RING_PIECES) * RING_RADIUS,
    });
  }
}

/** How many pieces of the ring round a building stand. */
const countRing = (s: State, player: Player, struct: Struct) =>
  s.walls.filter((wall) => {
    if (wall.o !== player.id) return false;
    const away = lengthOf((wall.x1 + wall.x2) / 2 - struct.x, (wall.y1 + wall.y2) / 2 - struct.y);
    return Math.abs(away - RING_RADIUS) < RING_WIDTH;
  }).length;

/** The engineer looks for a hill this near to the building that its castle is to stand before. */
const HILL_WITHIN = 230;
/** How far round the top of a hill, and round open ground, it looks for room. */
const ROOM_ON_A_HILL = 60;
const ROOM_ON_THE_FLAT = 130;

/** The engineer's castles go up between its foremost building without one and the nearest rival base. */
export function pushCastlesForward(s: State, player: Player, _brain: Brain, mine: Struct[]) {
  if (!player.inv.castle) return;
  const castles = mine.filter((struct) => struct.k === 'castle');
  const bare = mine.filter(
    (struct) => !castles.some((castle) => distance(struct, castle) < RULES.castle.aura),
  );
  const front = foremost(s, player, bare.length ? bare : mine);
  if (!front) return;
  const { from, goal, away } = front;
  // A short way ahead of the building, but not right under the rival's walls
  const ahead = Math.min(from.k === 'base' ? 190 : 100, Math.max(60, away - 200)) / away;
  const place = { x: from.x + (goal.x - from.x) * ahead, y: from.y + (goal.y - from.y) * ahead };
  const hills = s.hills.map(([x, y]) => ({ x, y })).filter((hill) => distance(hill, from) < HILL_WITHIN);
  const hill = nearestTo(hills, place);
  if (hill && placeCastleNear(s, player, hill, ROOM_ON_A_HILL)) return;
  placeCastleNear(s, player, place, ROOM_ON_THE_FLAT);
}

/** Whichever of these buildings is nearest to a rival base, and that base. Null without rivals. */
function foremost(s: State, player: Player, mine: Struct[]) {
  let front: { from: Struct; goal: Struct; away: number } | null = null;
  for (const from of mine) {
    const goal = nearestRivalBase(s, player, from);
    if (!goal) continue;
    const away = distance(goal, from);
    if (away < (front?.away ?? 1e9)) front = { from, goal, away };
  }
  return front;
}

/** Tries to put one castle within `reach` of a place, the nearer the better. Says whether it stands. */
function placeCastleNear(s: State, player: Player, { x, y }: Place, reach: number) {
  for (let i = 0; i < TRIES && player.inv.castle > 0; i++) {
    const angle = Sim.rnd(s) * TAU;
    const radius = (reach * i) / TRIES;
    if (Sim.place(s, player.id, 'castle', x + Sim.cos(angle) * radius, y + Sim.sin(angle) * radius)) {
      return true;
    }
  }
  return false;
}
