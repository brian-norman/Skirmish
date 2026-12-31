// Putting troops, walls and buildings on a map.
import * as Sim from '../../sim.ts';
import { cos, RULES, sin } from '../../sim.ts';
import type { PlayerId, Point, Segment, State } from '../../sim/types.ts';
import { FULL_CIRCLE } from '../geometry.ts';

/** How far from the middle of a crowd its first troop stands, and how much further out the others are, by the root of their number. */
const CROWD_START = 14;
const CROWD_GROWTH = 11;
/** The angle from each troop to the next, in radians. With this one, the golden angle, they spread evenly. */
const GOLDEN_ANGLE = 2.39996;
/** Nobody is put nearer than this to the edge of the map. */
const EDGE = 12;
/** How long a piece of a round wall is, about. */
const WALL_PIECE = 39;

/** Puts `count` troops in a round crowd about (x, y), the first ones in the middle. */
export const addCrowd = (s: State, owner: PlayerId, count: number, x: number, y: number) => {
  for (let i = 0; i < count; i++) {
    const radius = CROWD_START + Math.sqrt(i) * CROWD_GROWTH;
    const angle = i * GOLDEN_ANGLE;
    Sim.addTroop(
      s,
      owner,
      Math.max(EDGE, Math.min(s.w - EDGE, x + cos(angle) * radius)),
      Math.max(EDGE, Math.min(s.h - EDGE, y + sin(angle) * radius)),
    );
  }
};

/** Wall pieces along part of a circle about (x, y). Angles in degrees: 0 is east, 90 is south. */
export function wallArc(x: number, y: number, radius: number, from: number, to: number): Segment[] {
  const count = Math.round((((to - from) / 360) * FULL_CIRCLE * radius) / WALL_PIECE);
  const end = (i: number): Point => {
    const angle = ((from + ((to - from) * i) / count) * FULL_CIRCLE) / 360;
    return [x + cos(angle) * radius, y + sin(angle) * radius];
  };
  return Array.from({ length: count }, (_, i) => {
    const [x1, y1] = end(i);
    const [x2, y2] = end(i + 1);
    return { x1, y1, x2, y2 };
  });
}

/** Puts up all of these walls for somebody. */
export const addWalls = (s: State, owner: PlayerId, pieces: Segment[]) => {
  for (const { x1, y1, x2, y2 } of pieces) Sim.addWall(s, owner, x1, y1, x2, y2);
};

/** Puts down a base with its ring of walls and `count` troops. */
export const addBase = (s: State, owner: PlayerId, x: number, y: number, count: number) => {
  Sim.addStruct(s, 'base', owner, x, y);
  addWalls(s, owner, wallArc(x, y, RULES.gate.radius, 0, 360));
  addCrowd(s, owner, count, x, y);
};

/** Puts down a barracks at each of these spots, with `count` troops each. */
export const addBarracks = (s: State, owner: PlayerId, spots: Point[], count = 0) => {
  for (const [x, y] of spots) {
    Sim.addStruct(s, 'barracks', owner, x, y);
    addCrowd(s, owner, count, x, y);
  }
};
