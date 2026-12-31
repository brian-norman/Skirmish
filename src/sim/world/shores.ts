// Shores drawn as a line: a lake, and a coast with bays.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { inside, segDist } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { Outline, Point, Shape, State, Struct } from '../types.ts';

/** A lake has a corner about every so many map units along its radius, but never fewer than this. */
const LAKE_UNITS_PER_CORNER = 8;
const FEWEST_LAKE_CORNERS = 18;

/** How many corners a coast has. */
const COAST_CORNERS = 120;
/** How much sea there is between the coast and the edge of the map, before it wobbles. */
const SEA_AT_EDGE = 20;
/** How near to the edge of the map the coast may come. */
const COAST_MARGIN = 10;
/** How much the coast wobbles, as a share of the way out from the middle. */
const COAST_WOBBLE = 0.035;
/** How much land there is at least between a gate and a corner of the coast, and a stretch of it. */
const LAND_TO_CORNER = 62;
const LAND_TO_STRETCH = 44;
/** How far a corner is moved out at a time when its stretch comes too near, and how many times at most all of them are looked at. */
const PUSH_STEP = 9;
const PUSH_ROUNDS = 6;

/** A bay: the angle at which it bites into the land, and how deep, as a share of the way to the middle. */
interface Bay {
  angle: number;
  depth: number;
}

/** The outline of a lake with a wobbly shore, at most 1 + 2 * wild times `radius` from its middle. Four random draws. */
export function lakeOutline(s: State, x: number, y: number, radius: number, wild: number): Outline {
  const wobbleOfTwo = rnd(s) * TAU;
  const wobbleOfThree = rnd(s) * TAU;
  const narrowing = 1 - rnd(s) * 0.22;
  const turn = rnd(s) * TAU;
  const cosTurn = cos(turn);
  const sinTurn = sin(turn);
  const corners = Math.max(FEWEST_LAKE_CORNERS, Math.round(radius / LAKE_UNITS_PER_CORNER));
  const outline: Outline = [];
  for (let i = 0; i < corners; i++) {
    const angle = (i * TAU) / corners;
    const far = radius * (1 + wild * (cos(2 * angle + wobbleOfTwo) + cos(3 * angle + wobbleOfThree)));
    const along = cos(angle) * far;
    const across = sin(angle) * far * narrowing;
    outline.push([
      Math.round(x + along * cosTurn - across * sinTurn),
      Math.round(y + along * sinTurn + across * cosTurn),
    ]);
  }
  return outline;
}

/** How deep a bay bites when there are `count` of them: the fewer, the deeper. One random draw. */
function drawBayDepth(s: State, count: number): number {
  if (count > 2) return 0.34 + rnd(s) * 0.06;
  if (count === 2) return 0.44 + rnd(s) * 0.12;
  return 0.55 + rnd(s) * 0.15;
}

/**
 * Bays halfway between bases, beginning at any of the gaps: two on opposite sides, any others side by side. One random draw, and one for each bay.
 */
function drawBays(s: State, ringTurn: number, count: number): Bay[] {
  const players = s.players.length;
  const firstGap = Math.floor(rnd(s) * players);
  const gapsApart = count === 2 ? Math.floor(players / 2) : 1;
  return Array.from({ length: Math.min(players, count) }, (_, i): Bay => {
    const gap = firstGap + i * gapsApart;
    return { angle: ringTurn + ((gap + 0.5) * TAU) / players, depth: drawBayDepth(s, count) };
  });
}

/** Half the width of each bay, as an angle seen from the middle. A single one is a little wider. */
const bayReach = (players: number, count: number) =>
  Math.min(0.8, ((0.46 * TAU) / players) * (count === 1 ? 1.15 : 1));

/** How much of the way out from the middle, `far`, is left at this angle once the bays have bitten into it. */
function bitten(far: number, angle: number, bays: Bay[], reach: number): number {
  let left = far;
  for (const bay of bays) {
    let off = angle - bay.angle;
    off -= TAU * Math.round(off / TAU);
    off /= reach;
    if (off * off < 1) left *= 1 - bay.depth * (1 - off * off) * (1 - off * off);
  }
  return left;
}

/** The nearest place along one side of the map that a coast may have. `size`: how long that side is. */
const withinMargin = (place: number, size: number) =>
  Math.max(COAST_MARGIN, Math.min(size - COAST_MARGIN, place));

/** Moves a place on the coast out until there is room to walk round every gate. */
function outsideGates(bases: Struct[], place: Point): Point {
  const room = RULES.gate.radius + LAND_TO_CORNER;
  let [x, y] = place;
  for (const base of bases) {
    const dx = x - base.x;
    const dy = y - base.y;
    const distance = lengthOf(dx, dy);
    if (distance < room) {
      x = base.x + (dx / distance) * room;
      y = base.y + (dy / distance) * room;
    }
  }
  return [x, y];
}

/** Moves a corner of the coast one step away from a base. Changes the corner itself. */
function pushAway(s: State, corner: Point, base: Struct) {
  const [x, y] = corner;
  const distance = lengthOf(x - base.x, y - base.y);
  corner[0] = withinMargin(Math.round(x + ((x - base.x) / distance) * PUSH_STEP), s.w);
  corner[1] = withinMargin(Math.round(y + ((y - base.y) / distance) * PUSH_STEP), s.h);
}

/** Straight shores between two corners can still cut close: move both corners out until they do not. Changes the corners of `coast`. */
function clearStretches(s: State, coast: Outline, bases: Struct[]) {
  const room = RULES.gate.radius + LAND_TO_STRETCH;
  for (let round = 0; round < PUSH_ROUNDS; round++) {
    for (let i = 0; i < coast.length; i++) {
      const from = coast[i];
      const to = coast[(i + 1) % coast.length];
      for (const base of bases) {
        if (segDist(base.x, base.y, ...from, ...to) >= room) continue;
        pushAway(s, from, base);
        pushAway(s, to, base);
      }
    }
  }
}

/**
 * Gives the map a coast: something between a circle and a rectangle, with a wobble, and bays biting in halfway between bases, the first of which
 * is at the angle `ringTurn`. Only for a shape with a `coast`, and while there are no buildings but the bases. Sets `s.coast`, unless a base
 * would end up in the sea.
 */
export function makeCoast(s: State, ringTurn: number, shape: Shape) {
  const { coast: squareness = 0, bays: bayCount = 0 } = shape;
  const bases = s.structs;
  const bays = drawBays(s, ringTurn, bayCount);
  const reach = bayReach(s.players.length, bayCount);
  const wobbleOfTwo = rnd(s) * TAU;
  const wobbleOfThree = rnd(s) * TAU;
  const wobbleOfFive = rnd(s) * TAU;
  const coast: Outline = [];
  for (let i = 0; i < COAST_CORNERS; i++) {
    const angle = (i * TAU) / COAST_CORNERS;
    const dx = cos(angle);
    const dy = sin(angle);
    const box = 1 / Math.sqrt(Math.sqrt(dx * dx * dx * dx + dy * dy * dy * dy));
    const wobble =
      cos(2 * angle + wobbleOfTwo) + cos(3 * angle + wobbleOfThree) + cos(5 * angle + wobbleOfFive);
    const far = bitten(1 + (box - 1) * squareness + COAST_WOBBLE * wobble, angle, bays, reach);
    const [x, y] = outsideGates(bases, [
      s.w / 2 + dx * far * (s.w / 2 - SEA_AT_EDGE),
      s.h / 2 + dy * far * (s.h / 2 - SEA_AT_EDGE),
    ]);
    coast.push([Math.round(withinMargin(x, s.w)), Math.round(withinMargin(y, s.h))]);
  }
  clearStretches(s, coast, bases);
  if (bases.every((base) => inside(coast, base.x, base.y))) s.coast = coast;
}
