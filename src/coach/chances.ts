// What there is to do or to beware of in the war, for the cues.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Piece, Point, State, Struct, Troop } from '../sim/types.ts';
import { baseOf, distance, FOE, lengthOf, ME, myTroops, nearestTo, pointOf, rivalTroops } from './finding.ts';
import type { Place } from './finding.ts';
import type { CueView } from './types.ts';

// ---- rivals who come for something ---------------------------------------------

/** Whoever is going to within so much of a building is after it. */
const AFTER_IT_WITHIN = 110;
/** Rivals this far off can still be stopped by a wall. */
const STILL_FAR_OFF = 190;

/** The building of yours that a rival is going to, if any. */
const goalOf = (s: State, rival: Troop) =>
  s.structs.find(
    (struct) => struct.o === ME && lengthOf(rival.tx - struct.x, rival.ty - struct.y) < AFTER_IT_WITHIN,
  );

/** A band of rivals on its way to something of yours, and still some way off. */
export const raiders = (s: State): Troop[] =>
  rivalTroops(s).filter((rival) => {
    const goal = rival.moving && goalOf(s, rival);
    return goal && distance(rival, goal) > STILL_FAR_OFF;
  });

/** Where a wall would stop them: a straight line across their way, three pieces long, in front of what they are after. */
export function wallLineAcross(s: State): [Point, Point] | null {
  const band = raiders(s);
  const goal = band.length ? goalOf(s, band[0]) : undefined;
  if (!goal) return null;
  const dx = band.reduce((sum, troop) => sum + troop.x, 0) / band.length - goal.x;
  const dy = band.reduce((sum, troop) => sum + troop.y, 0) / band.length - goal.y;
  const away = lengthOf(dx, dy);
  const ux = dx / away;
  const uy = dy / away;
  const nearest = goal.k === 'base' ? RULES.gate.radius + 40 : 90;
  for (let radius = nearest; radius < away - 60; radius += 15) {
    const x = goal.x + ux * radius;
    const y = goal.y + uy * radius;
    /** A place on the line, so many pieces of wall from its middle. */
    const along = (pieces: number): Point => [
      x - uy * pieces * RULES.wall.length,
      y + ux * pieces * RULES.wall.length,
    ];
    const isFree = (from: number) => {
      const [x1, y1] = along(from);
      const [x2, y2] = along(from + 1);
      return !Sim.wallBlockedAt(s, ME, { x1, y1, x2, y2 });
    };
    if ([-1.5, -0.5, 0.5].every(isFree)) return [along(-1.5), along(1.5)];
  }
  return null;
}

/** The building of yours that is being taken. */
export const buildingUnderAttack = (s: State): Struct | undefined =>
  s.structs.find((struct) => struct.o === ME && struct.capBy === FOE);

// ---- what to go for ---------------------------------------------------------------

/** Whether you are taking their base. */
export const isTheirBaseFalling = (s: State) =>
  s.structs.some((struct) => struct.k === 'base' && struct.o === FOE && struct.capBy === ME);
/** A crate or wagon, but not the siege crate. */
export const supplyCrate = (s: State) => s.drops.find((drop) => drop.k !== 'siege');
/** The siege crate, if one is lying there or on its way down. */
export const siegeCrate = (s: State) => s.drops.find((drop) => drop.k === 'siege');
/** The grey building nearest to your base that nobody is taking. */
export const nearestGrey = (s: State) =>
  nearestTo(
    s.structs.filter((struct) => struct.o < 0 && struct.capBy < 0),
    baseOf(s, ME),
  );
/** The top of the hill nearest to your base. */
export const nearestHill = (s: State): Place | null =>
  nearestTo(
    s.hills.map(([x, y]) => ({ x, y })),
    baseOf(s, ME),
  );
/** How many of your troops stand still. */
export const countIdle = (s: State) => myTroops(s).filter((troop) => !troop.moving).length;

/** A building this near to their base gets help from there. */
const HELPED_FROM_THE_BASE = 230;
/** Whoever is this near to a building guards it. */
const GUARDS_WITHIN = 200;

/** A building of theirs, away from their base, with so few people about that those who stand still could take it. */
export function weakOutpost(s: State) {
  const base = baseOf(s, FOE);
  const idle = countIdle(s);
  const isWeak = (struct: Struct) =>
    rivalTroops(s).filter((troop) => distance(troop, struct) < GUARDS_WITHIN).length * 2 + 8 <= idle;
  return nearestTo(
    s.structs.filter(
      (struct) =>
        struct.k !== 'base' &&
        struct.o === FOE &&
        struct.capBy < 0 &&
        distance(struct, base) > HELPED_FROM_THE_BASE &&
        isWeak(struct),
    ),
    baseOf(s, ME),
  );
}

/** How many times as many it takes when an extra die helps them. */
const AGAINST_AN_EXTRA_DIE = 1.4;

/**
 * Can everyone you have take their base? A few more than they have is not enough: you arrive in a long line, at a gate, their barracks go on
 * training, and a castle or a last stand gives them an extra die. Measured by first-war.test.ts, which sends everybody once when told to.
 */
export function canTakeTheirBase(s: State) {
  const base = baseOf(s, FOE);
  const hasExtraDie =
    s.players[FOE].stand ||
    s.structs.some(
      (struct) => struct.k === 'castle' && struct.o === FOE && distance(struct, base) < RULES.castle.aura,
    );
  const { times, more } = lead(s);
  const against = rivalTroops(s).length * times * (hasExtraDie ? AGAINST_AN_EXTRA_DIE : 1);
  return myTroops(s).length >= against + more;
}

/** How many times as many troops as they have it takes, and how many more. The endgame makes it easier, and siege power easier still. */
function lead(s: State) {
  if (Sim.sieging(s, ME)) return { times: 1.2, more: 6 };
  if (s.final !== null) return { times: 2, more: 10 };
  return { times: 2.2, more: 22 };
}

// ---- what is in the tray -----------------------------------------------------------

/** Whether you have one of these in the tray. */
export const hasPiece = (piece: Piece) => (s: State) => s.players[ME].inv[piece] > 0;
/** Whether you have put one on the map since the cue came up. */
export const hasPlaced =
  (piece: Piece) =>
  ({ s }: CueView<unknown>) =>
    s.players[ME].inv[piece] < s.coach.n[piece];

/** In how many directions from a building it looks for room, over a full turn. */
const DIRECTIONS = 16;

/** Open ground for a building, near what you have. A castle goes on the side the rival comes from. */
export function roomFor(s: State, piece: 'barracks' | 'castle'): Point | null {
  const rival = baseOf(s, FOE);
  const base = baseOf(s, ME);
  const own = s.structs.filter((struct) => struct.o === ME);
  const beside = piece === 'castle' ? (nearestTo(own, rival) ?? base) : base;
  const pull = piece === 'castle' ? 0.5 : -0.3; // towards the rival, or away from them
  let best: Point | null = null;
  let least = 1e9;
  for (let radius = 50; radius < 260; radius += 15) {
    for (let i = 0; i < DIRECTIONS; i++) {
      const angle = (i * Math.PI) / (DIRECTIONS / 2);
      const place = { x: beside.x + Sim.cos(angle) * radius, y: beside.y + Sim.sin(angle) * radius };
      if (Sim.blockedAt(s, ME, piece, place.x, place.y)) continue;
      const cost = radius + distance(place, rival) * pull;
      if (cost < least) {
        least = cost;
        best = pointOf(place);
      }
    }
  }
  return best;
}
