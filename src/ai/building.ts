// Putting up barracks, castles and walls.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Piece, Player, State, Struct } from '../sim/types.ts';
import { distance, distanceToNearest, nearestCircle, nearestRivalBase, TAU } from './places.ts';
import type { Brain, Place } from './types.ts';

/** How often the usual builder tries to find room for a piece, and how many of those tries for a castle are on a hill. */
const TRIES = 14;
const TRIES_ON_A_HILL = 5;
/** How far from the building it stands beside it looks for a hill for its castle. */
const HILL_WITHIN = 330;
/** How many pieces of wall it lays in a row, and does not begin with fewer. */
const PIECES_OF_WALL = 6;

/** How many places the builder with judgement compares for each building. */
const PLACES_TO_COMPARE = 40;
/** How far within the reach of a castle a building should stand, to have its troops within it too. */
const INSIDE_CASTLE_REACH = 25;
/** From this far on, rivals are no reason to prefer one place to another. */
const FAR_FROM_RIVALS = 600;

/** One of its buildings, any of them. */
const anyOf = (s: State, mine: Struct[]) => mine[Math.floor(Sim.rnd(s) * mine.length)];

/** Puts everything in its tray on the map that it finds room for, but for the airstrikes. */
export function buildFromTray(s: State, player: Player, brain: Brain) {
  const mine = s.structs.filter((struct) => struct.o === player.id);
  if (!mine.length) return;
  brain.lay?.(s, player, brain, mine);
  // What only its temper may place is out of the usual builder's sight meanwhile.
  const saved = (brain.saves || []).map((piece): [Piece, number] => [piece, player.inv[piece]]);
  for (const [piece] of saved) player.inv[piece] = 0;
  buildAsUsual(s, player, brain, mine);
  for (const [piece, count] of saved) player.inv[piece] = count;
}

/** Builds beside what it has, here and there, and puts a wall in front of something. */
function buildAsUsual(s: State, player: Player, brain: Brain, mine: Struct[]) {
  // Whatever this puts up is in `mine` afterwards, so that the rest is built beside it too. What the usual builder puts up is not.
  if (brain.fort) buildAroundCastles(s, player, mine);
  if (!hasEnoughBarracks(brain, mine)) placeSomewhere(s, player, 'barracks', mine);
  placeSomewhere(s, player, 'castle', mine);
  if (player.inv.wall >= PIECES_OF_WALL) wallTowardsRival(s, player, mine);
}

/** Whether it has as many barracks as its level allows. Without `posts` there is no limit. */
const hasEnoughBarracks = (brain: Brain, mine: Struct[]) =>
  brain.posts !== undefined && mine.filter((struct) => struct.k === 'barracks').length >= brain.posts;

/** Puts every building of a kind that it has in its tray beside any of its own, wherever there turns out to be room. */
function placeSomewhere(s: State, player: Player, kind: 'barracks' | 'castle', mine: Struct[]) {
  for (let attempt = 0; attempt < TRIES && player.inv[kind] > 0; attempt++) {
    const beside = anyOf(s, mine);
    const angle = Sim.rnd(s) * TAU;
    const radius = (beside.k === 'base' ? 175 : 85) + Sim.rnd(s) * 110;
    // A castle belongs on high ground.
    const hill =
      kind === 'castle' && attempt < TRIES_ON_A_HILL ? nearestCircle(s.hills, [beside], HILL_WITHIN) : null;
    if (hill) {
      // The first try is the very top, and each one after it a little further down.
      const x = hill[0] + Sim.cos(angle) * attempt * 12;
      const y = hill[1] + Sim.sin(angle) * attempt * 12;
      Sim.place(s, player.id, kind, x, y);
    } else {
      const x = beside.x + Sim.cos(angle) * radius;
      const y = beside.y + Sim.sin(angle) * radius;
      Sim.place(s, player.id, kind, x, y);
    }
  }
}

/** Walls: a short arc facing the closest rival, in front of something worth keeping. */
function wallTowardsRival(s: State, player: Player, mine: Struct[]) {
  const behind = anyOf(s, mine);
  const rival = nearestRivalBase(s, player, behind);
  if (!rival) return;
  const radius = (behind.k === 'base' ? RULES.gate.radius + 34 : 92) + Sim.rnd(s) * 30;
  const turn = RULES.wall.length / radius; // the angle that one piece of wall takes up
  const middle = Sim.atan2(rival.y - behind.y, rival.x - behind.x);
  const start = middle - (turn * PIECES_OF_WALL) / 2;
  for (let i = 0; i < PIECES_OF_WALL; i++) {
    const from = start + i * turn;
    const to = from + turn;
    Sim.placeWall(s, player.id, {
      x1: behind.x + Sim.cos(from) * radius,
      y1: behind.y + Sim.sin(from) * radius,
      x2: behind.x + Sim.cos(to) * radius,
      y2: behind.y + Sim.sin(to) * radius,
    });
  }
}

/**
 * Build like someone who knows what an extra die is worth: barracks within reach of a castle, castles where they cover the most, and all of it
 * away from rivals. Adds what it builds to `mine`.
 */
function buildAroundCastles(s: State, player: Player, mine: Struct[]) {
  const theirs = s.structs.filter((struct) => struct.o >= 0 && !Sim.ally(s, struct.o, player.id));
  for (const kind of ['castle', 'barracks'] as const) {
    while (player.inv[kind] > 0) {
      const place = bestPlaceFor(s, player, kind, mine, theirs);
      const built = place && Sim.place(s, player.id, kind, place.x, place.y);
      if (!built) break;
      mine.push(built);
    }
  }
}

/** The best of many places beside its buildings for a castle or barracks, or null when there is room in none of them. */
function bestPlaceFor(
  s: State,
  player: Player,
  kind: 'castle' | 'barracks',
  mine: Struct[],
  theirs: Struct[],
): Place | null {
  const castles = mine.filter((struct) => struct.k === 'castle');
  const uncovered = mine.filter((struct) => struct.k !== 'castle' && !isCovered(struct, castles));
  let best: Place | null = null;
  let highest = -1;
  for (let i = 0; i < PLACES_TO_COMPARE; i++) {
    const place = placeBeside(s, anyOf(s, mine));
    if (Sim.blockedAt(s, player.id, kind, place.x, place.y)) continue;
    const safety = Math.min(FAR_FROM_RIVALS, distanceToNearest(theirs, place)) / FAR_FROM_RIVALS;
    const score =
      kind === 'castle'
        ? castleScore(s, place, uncovered, safety)
        : (isCovered(place, castles) ? 1 : 0) + safety;
    if (score > highest) {
      highest = score;
      best = place;
    }
  }
  return best;
}

/** Somewhere round a building, a little further out round a base, which has a gate. */
function placeBeside(s: State, struct: Struct): Place {
  const angle = Sim.rnd(s) * TAU;
  const radius = (struct.k === 'base' ? 165 : 60) + Sim.rnd(s) * 90;
  return { x: struct.x + Sim.cos(angle) * radius, y: struct.y + Sim.sin(angle) * radius };
}

/** How good a place is for a castle: a point for each building that it would cover and no other castle does, and a little for high and safe ground. */
const castleScore = (s: State, place: Place, uncovered: Struct[], safety: number) =>
  uncovered.filter((struct) => isWithinCastleReach(struct, place)).length +
  (Sim.height(s, place.x, place.y) > 0 ? 0.7 : 0) +
  safety * 0.5;

/** Whether one of these castles gives its extra die to whoever stands at this place. */
const isCovered = (place: Place, castles: Struct[]) =>
  castles.some((castle) => isWithinCastleReach(castle, place));

/** Whether two places are near enough to each other for a castle at one to cover the other. */
const isWithinCastleReach = (a: Place, b: Place) => distance(a, b) < RULES.castle.aura - INSIDE_CASTLE_REACH;
