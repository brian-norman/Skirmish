// Where everything stands on the hills and in the forests: terraces, cracks, grass and trees. Only sums, worked out once for a map.
import { RULES } from '../../sim.ts';
import type { Circle, Point } from '../../sim/types.ts';
import { chanceAt } from '../maths.ts';
import type { Crack, Relief, Terrace, Trees } from '../types.ts';

/** How high a rock face is drawn: a share of its hill's radius, and at least and at most so many map units. */
const DROP_SHARE = 0.1;
const LOWEST_DROP = 6;
const HIGHEST_DROP = 13;

/** Map units from one crack in a rock face to the next: at least, and how many more it may be. */
const CRACKS_APART = 7;
const CRACKS_APART_VARIES = 8;

/** How far one place on a spiral is turned from the last, in radians. It is near the golden angle, so the places are spread evenly. */
const SPIRAL_TURN = 2.4;

/** How thickly grass grows: the pitch of its spiral, how many of the places get some, and how far apart two tufts are at least. */
const TUFT_PITCH = 15;
const TUFT_CHANCE = 0.62;
const TUFTS_APART = 17;
/** How far tufts stay from the foot of the hill, and from every edge and rock face, in map units. */
const TUFT_INSIDE_HILL = 8;
const TUFT_CLEAR_OF_EDGE = 7;

/** How thickly trees stand: the pitch of their spiral, and how far apart two are at least, in map units. */
const TREE_PITCH = 9.5;
const TREES_APART = 14.5;
/** Trees are taller than wide, so those behind each other count as a little nearer than they are. */
const TREES_NEARER_IN_DEPTH = 0.85;
/** How far inside a forest the foot of a tree and its top are at least, and how tall a tree of the usual size is, in map units. */
const FOOT_INSIDE_WOOD = 5;
const TOP_INSIDE_WOOD = 1;
const TREE_HEIGHT = 17;

/** Places spread evenly over a circle, from its middle to `limit` map units from it. `start`, below 1, is how far along the spiral the first one is. */
function spiralOver(x: number, y: number, pitch: number, start: number, limit: number): Point[] {
  const places: Point[] = [];
  for (let i = 0; ; i++) {
    const distance = pitch * Math.sqrt(i + start);
    if (!(distance < limit)) return places;
    const angle = i * SPIRAL_TURN + x;
    places.push([x + Math.cos(angle) * distance, y + Math.sin(angle) * distance]);
  }
}

/** The hills that were last worked out. */
let lastRelief: Relief | null = null;

/**
 * What is drawn of these hills. They are overlapping circles drawn as one shape: a stack of terraces seen a little from the south, one for each ring.
 * The edge of a flat top is exactly where the rules put the ring; the rock face below it is only drawn. Where everything stands is worked out once,
 * and each piece of ground draws what lies in it.
 */
export function reliefOf(hills: Circle[]): Relief {
  if (lastRelief?.of === hills && lastRelief.n === hills.length) return lastRelief;
  const steps = RULES.hill.rings.map((share) => {
    const rings = hills.map(([x, y, radius]): Terrace => [x, y, radius * share, dropOf(radius)]);
    return { rings, cracks: rings.flatMap((ring) => cracksIn(ring)) };
  });
  lastRelief = { of: hills, n: hills.length, steps, tufts: tuftsOn(hills) };
  return lastRelief;
}

/** How high the rock faces of a hill are drawn. */
const dropOf = (hillRadius: number) => Math.max(LOWEST_DROP, Math.min(HIGHEST_DROP, hillRadius * DROP_SHARE));

/** The cracks in the rock face of a terrace, from west to east. */
function cracksIn([x, y, radius, drop]: Terrace): Crack[] {
  const cracks: Crack[] = [];
  let across = -radius + 5;
  for (let i = 0; across < radius - 3; i++) {
    cracks.push([
      x + across,
      y + Math.sqrt(radius * radius - across * across),
      (chanceAt(i, x) - 0.5) * 3,
      drop * (0.4 + 0.6 * chanceAt(y, i)),
    ]);
    across += CRACKS_APART + CRACKS_APART_VARIES * chanceAt(x + i, y + radius);
  }
  return cracks;
}

/** Where grass grows on these hills, clear of every edge and rock face. */
function tuftsOn(hills: Circle[]): Point[] {
  const tufts: Point[] = [];
  for (const [x, y, radius] of hills) {
    for (const place of spiralOver(x, y, TUFT_PITCH, 0.5, radius - TUFT_INSIDE_HILL)) {
      const [tuftX, tuftY] = place;
      if (
        chanceAt(tuftX, tuftY) < TUFT_CHANCE &&
        isClearOfEdges(hills, tuftX, tuftY) &&
        !tufts.some((other) => Math.hypot(other[0] - tuftX, other[1] - tuftY) < TUFTS_APART)
      ) {
        tufts.push(place);
      }
    }
  }
  return tufts;
}

/** Is there no edge of a terrace near this place, nor the rock face below one? */
const isClearOfEdges = (hills: Circle[], x: number, y: number) =>
  hills.every(([hillX, hillY, radius]) =>
    RULES.hill.rings.every((share) => {
      const drop = dropOf(radius);
      // To the south the rock face reaches farther out than the edge. Its middle is what counts, half a drop below.
      const below = (Math.max(-1, Math.min(1, (y - hillY) / drop)) * drop) / 2;
      const distance = Math.hypot(x - hillX, y - hillY);
      return Math.abs(distance - radius * share - Math.max(0, below)) > TUFT_CLEAR_OF_EDGE;
    }),
  );

/** The trees that were last worked out. */
let lastTrees: Trees | null = null;

/** A fir, as outlines round its foot. */
export const FIR_PARTS: Record<'shade' | 'trunk' | 'lit' | 'dim', Point[]> = {
  shade: [
    [-5, 1],
    [6, 1],
    [14, 6],
    [3, 4],
  ],
  trunk: [
    [-1.5, -3],
    [1.5, -3],
    [1.5, 2.5],
    [-1.5, 2.5],
  ],
  lit: [
    [0, -17],
    [0, -1],
    [-6.5, -1],
    [-2.6, -7.5],
    [-5, -7.5],
  ],
  dim: [
    [0, -17],
    [5, -7.5],
    [2.6, -7.5],
    [6.5, -1],
    [0, -1],
  ],
};

/**
 * The trees of these forests. A forest lies flat, or it would pass for a hill: its height is in the firs, lit and shaded from the same side. Its edge
 * is where the rules put it.
 */
export function treesOf(woods: Circle[]): Trees {
  if (lastTrees?.of === woods && lastTrees.n === woods.length) return lastTrees;
  const all: Trees['all'] = [];
  for (const [woodX, woodY, radius] of woods) {
    for (const [x, y] of spiralOver(woodX, woodY, TREE_PITCH, 0.3, radius)) {
      const size = 0.8 + 0.45 * chanceAt(x, y);
      if (
        isInsideWoods(woods, x, y, FOOT_INSIDE_WOOD) &&
        isInsideWoods(woods, x, y - TREE_HEIGHT * size, TOP_INSIDE_WOOD) &&
        !all.some((tree) => Math.hypot(tree[0] - x, (tree[1] - y) * TREES_NEARER_IN_DEPTH) < TREES_APART)
      ) {
        all.push([x, y, size]);
      }
    }
  }
  lastTrees = { of: woods, n: woods.length, all };
  return lastTrees;
}

/** Is this place in one of the forests, and at least `margin` from its edge? */
const isInsideWoods = (woods: Circle[], x: number, y: number, margin: number) =>
  woods.some(([woodX, woodY, radius]) => Math.hypot(x - woodX, y - woodY) < radius - margin);
