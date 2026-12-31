// Working out a line of walls, piece by piece just as the rules will build it. Knows nothing of the page: walls.ts connects it to the finger.
import type { PlannedWall } from '../render/types.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { PlayerId, Point, Segment, State, Wall } from '../sim/types.ts';
import { distance, roundToTenth } from './places.ts';
import type { Drawing, Joint } from './types.ts';

/** Who draws a line, and on what. */
export interface Drafter {
  state: State;
  seat: PlayerId;
  /** The camera's: pixels of the screen to a map unit. */
  zoom: number;
  /** With a finger, which is less exact than a mouse. */
  touch: boolean;
}

/** A line taken on to the pointer. */
interface TracedLine {
  /** The ends of the pieces that are settled. The last piece still swings, and is only in the plan. */
  nodes: Point[];
  plan: PlannedWall[];
  /** The wall at its end, if it joins one. */
  end: Joint | null;
}

/** A line as it is now, and what to remember of it for the next move of the pointer. */
export interface DrawnLine extends TracedLine {
  /** What to remember as the wall it sets out from. */
  start: Joint | null;
  /** Where the plan joins walls that stand. */
  joins: Joint[];
}

const PIECE_LENGTH = RULES.wall.length;

// ---- joining the walls that stand. In map units, unless a name says otherwise -------------------------

/** An end is loose if no other wall comes this near. */
const TOUCHING = 12;
/** A wall whose first end is this far away, across or down, cannot touch. */
const TOO_FAR_TO_TOUCH = 60;

/** How near to a wall the pointer must be to join it, measured on the screen so that it works zoomed out. */
const REACH_PX = { finger: 30, mouse: 20 };
const SHORTEST_REACH = 28;
const LONGEST_REACH = 48;

/** An end that another wall touches, and a place halfway along a wall, count as so many times further away than a loose end. */
const HANDICAP = { takenEnd: 1.8, halfway: 2 };

/** A line of fewer nodes neither closes on itself nor goes straight back to the wall it set out from. */
const NODES_BEFORE_TURNING_BACK = 4;

/** Where a wall begins and where it ends. */
const endsOf = (wall: Segment): [Point, Point] => [
  [wall.x1, wall.y1],
  [wall.x2, wall.y2],
];

/** How far a place is from a wall. */
const distanceToWall = (wall: Segment, [x, y]: Point) =>
  Sim.segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2);

/** The place on a wall that is nearest to this one. */
function nearestPlaceOn(wall: Segment, [x, y]: Point): Point {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const along = (x - wall.x1) * dx + (y - wall.y1) * dy;
  const share = Math.max(0, Math.min(1, along / (dx * dx + dy * dy || 1)));
  return [wall.x1 + dx * share, wall.y1 + dy * share];
}

/** Walls that are as good as our own. */
const friendlyWalls = (state: State, seat: PlayerId) =>
  state.walls.filter((wall) => Sim.ally(state, wall.o, seat));

/** Whether no other wall touches this end of `wall`. */
export const isLooseEnd = (walls: Wall[], wall: Wall, end: Point) =>
  !walls.some(
    (other) =>
      other !== wall &&
      Math.abs(other.x1 - end[0]) < TOO_FAR_TO_TOUCH &&
      Math.abs(other.y1 - end[1]) < TOO_FAR_TO_TOUCH &&
      distanceToWall(other, end) < TOUCHING,
  );

/** The ends of walls that a new one could join. */
export function findLooseEnds(state: State, seat: PlayerId): Point[] {
  const walls = friendlyWalls(state, seat);
  return walls.flatMap((wall) => endsOf(wall).filter((end) => isLooseEnd(walls, wall, end)));
}

/** Somewhere a line could join, and how far that counts as. */
interface Offer {
  place: Point;
  /** Missing for the line's own beginning. */
  wall?: Wall;
  distance: number;
}

/** Where a line that is near `at` could join this wall. */
function offersOf(walls: Wall[], wall: Wall, at: Point): Offer[] {
  const ends = endsOf(wall).map((end) => ({
    place: end,
    wall,
    distance: distance(end, at) * (isLooseEnd(walls, wall, end) ? 1 : HANDICAP.takenEnd),
  }));
  const halfway = nearestPlaceOn(wall, at);
  return [...ends, { place: halfway, wall, distance: distance(halfway, at) * HANDICAP.halfway }];
}

/**
 * Where a line would join a wall near the pointer. Loose ends reach furthest: a second row beside a finished one must not be drawn into it.
 * `line` is what has been drawn so far.
 */
export function findJoint(
  { state, seat, zoom, touch }: Drafter,
  at: Point,
  line: Point[] = [],
): Joint | null {
  const walls = friendlyWalls(state, seat);
  const isYoung = line.length < NODES_BEFORE_TURNING_BACK;
  const reachPx = touch ? REACH_PX.finger : REACH_PX.mouse;
  const reach = Math.max(SHORTEST_REACH, Math.min(LONGEST_REACH, reachPx / zoom));

  // Round to its own beginning
  const offers: Offer[] = isYoung ? [] : [{ place: line[0], distance: distance(line[0], at) }];
  for (const wall of walls) {
    if (distanceToWall(wall, at) >= reach) continue;
    // Not straight back to where it set out from
    if (line.length && isYoung && distanceToWall(wall, line[0]) < TOUCHING) continue;
    offers.push(...offersOf(walls, wall, at));
  }

  let nearest: Joint | null = null;
  let least = reach;
  for (const offer of offers) {
    if (offer.distance < least) {
      least = offer.distance;
      nearest = [...offer.place];
      nearest.w = offer.wall;
    }
  }
  return nearest;
}

// ---- pieces that the rules allow -----------------------------------------------------------------------

/** How much shorter a piece may get to fit: in all, and at one end. It is tried in steps, and what is left has to be worth building. */
const SHORTEN = { step: 3, most: 24, mostAtOneEnd: 12, leaves: 10 };

/**
 * The rules want a little room between walls that meet at a sharp angle or halfway along, so a piece that joins one may stop just short.
 * Nobody fits through what is left. laid: the pieces before it. joinsAtStart, joinsAtEnd: whether it joins something there, as only those ends
 * may give way. Null when no shorter piece fits.
 */
export function fitBetweenWalls(
  { state, seat }: Pick<Drafter, 'state' | 'seat'>,
  piece: Segment,
  laid: Segment[],
  joinsAtStart: boolean,
  joinsAtEnd: boolean,
): Segment | null {
  const length = Math.hypot(piece.x2 - piece.x1, piece.y2 - piece.y1);
  const ux = (piece.x2 - piece.x1) / length;
  const uy = (piece.y2 - piece.y1) / length;
  const most = { start: joinsAtStart ? SHORTEN.mostAtOneEnd : 0, end: joinsAtEnd ? SHORTEN.mostAtOneEnd : 0 };
  for (let cut = SHORTEN.step; cut <= SHORTEN.most; cut += SHORTEN.step) {
    if (length - cut < SHORTEN.leaves) break;
    for (let atStart = 0; atStart <= cut; atStart += SHORTEN.step) {
      const atEnd = cut - atStart;
      if (atStart > most.start || atEnd > most.end) continue;
      const shorter = {
        x1: roundToTenth(piece.x1 + ux * atStart),
        y1: roundToTenth(piece.y1 + uy * atStart),
        x2: roundToTenth(piece.x2 - ux * atEnd),
        y2: roundToTenth(piece.y2 - uy * atEnd),
      };
      if (!Sim.wallBlockedAt(state, seat, shorter, laid)) return shorter;
    }
  }
  return null;
}

/**
 * The pieces between these places, each as the rules would build it after those before it, or with the reason why not. start, end: the walls
 * the line joins, or null.
 */
export function planWalls(
  drafter: Pick<Drafter, 'state' | 'seat'>,
  nodes: Point[],
  start: Joint | null,
  end: Joint | null,
): PlannedWall[] {
  const { state, seat } = drafter;
  let left = state.players[seat].inv.wall;
  const laid: Segment[] = [];
  const last = nodes.length - 2;

  return nodes.slice(1).map((to, i) => {
    const from = nodes[i];
    const piece: Segment = {
      x1: roundToTenth(from[0]),
      y1: roundToTenth(from[1]),
      x2: roundToTenth(to[0]),
      y2: roundToTenth(to[1]),
    };
    const why = Sim.wallBlockedAt(state, seat, piece, laid);
    const joinsAtStart = start !== null && i === 0;
    const joinsAtEnd = end !== null && i === last;
    const isJoining = joinsAtStart || joinsAtEnd;
    const shorter = why && isJoining ? fitBetweenWalls(drafter, piece, laid, joinsAtStart, joinsAtEnd) : null;
    if (why && !shorter) return { ...piece, why };

    const fitting = shorter ?? piece;
    if (left <= 0) return { ...fitting, why: 'Out of walls' };
    left--;
    laid.push(fitting);
    return { ...fitting, why: '' };
  });
}

// ---- following the pointer ----------------------------------------------------------------------------

/** The most pieces that one move of the pointer adds or takes away. */
const MOST_AT_ONCE = 40;
/** The last piece goes again when the pointer is this near to where it began. */
const PULLED_BACK = PIECE_LENGTH * 0.6;
/** What is left for the pointer to go gets a piece of its own from here on. */
const HALF_A_PIECE = PIECE_LENGTH / 2;
/** Pieces on the way to a joint may be a little longer than usual, so that no tiny one is needed. */
const LONGEST_TO_JOINT = PIECE_LENGTH * 1.08;

/** The place one piece away from `from`, towards `to`. */
function onePieceTowards(from: Point, to: Point): Point {
  const whole = distance(from, to);
  return [
    from[0] + ((to[0] - from[0]) / whole) * PIECE_LENGTH,
    from[1] + ((to[1] - from[1]) / whole) * PIECE_LENGTH,
  ];
}

/** Adds whole pieces for as long as the pointer is further away, or takes back those that it has been pulled back over. */
function followPointer(line: Point[], at: Point): Point[] {
  const nodes = [...line];
  for (let i = 0; i < MOST_AT_ONCE; i++) {
    const tip = nodes[nodes.length - 1];
    if (nodes.length > 1 && distance(nodes[nodes.length - 2], at) < PULLED_BACK) {
      nodes.pop();
    } else if (distance(tip, at) < PIECE_LENGTH) {
      break;
    } else {
      nodes.push(onePieceTowards(tip, at));
    }
  }
  return nodes;
}

/** The way from one place to another in this many equal pieces, without the first place. */
const inEqualPieces = (from: Point, to: Point, count: number) =>
  Array.from({ length: count }, (_, i): Point => [
    from[0] + ((to[0] - from[0]) * (i + 1)) / count,
    from[1] + ((to[1] - from[1]) * (i + 1)) / count,
  ]);

/** The plan for a line that goes on to the wall at `end`, or null when that is no way for it: too short, back past the pointer, or blocked. */
function planToJoint(
  drafter: Drafter,
  nodes: Point[],
  start: Joint | null,
  end: Joint,
  at: Point,
): PlannedWall[] | null {
  const tip = nodes[nodes.length - 1];
  const isLastTooShort = nodes.length > 1 && distance(tip, end) < HALF_A_PIECE;
  const settled = isLastTooShort ? nodes.slice(0, -1) : nodes;
  const from = settled[settled.length - 1];
  const left = distance(from, end);
  const leadsThere = settled.length > 1 || distance(end, at) < distance(from, at);
  if (left < HALF_A_PIECE || !leadsThere) return null;

  const pieces = inEqualPieces(from, end, Math.ceil(left / LONGEST_TO_JOINT));
  const plan = planWalls(drafter, [...settled, ...pieces], start, end);
  const isBlocked = plan.slice(settled.length - 1).some((piece) => piece.why);
  return isBlocked ? null : plan;
}

/**
 * Takes a line on to the pointer, like a metro line; pull back to undo. The last piece swings with the pointer, and joins a wall that is near
 * unless that puts it in the way.
 */
export function traceLine(drafter: Drafter, line: Point[], start: Joint | null, at: Point): TracedLine {
  const nodes = followPointer(line, at);
  const end = findJoint(drafter, at, nodes);
  const joined = end && planToJoint(drafter, nodes, start, end, at);
  if (joined) return { nodes, plan: joined, end };

  const tip = nodes[nodes.length - 1];
  const free = distance(tip, at) > HALF_A_PIECE ? [...nodes, onePieceTowards(tip, at)] : nodes;
  return { nodes, plan: planWalls(drafter, free, start, null), end: null };
}

/** The joints that there are. */
const joinsOf = (...joints: (Joint | null)[]) => joints.filter((joint) => joint !== null);

/** From here on, a line that goes along a wall is one of its own for good. */
const NODES_ON_ITS_OWN = 3;

/**
 * Draws a line on to the pointer. One that cannot set out from the wall where it began goes along that wall rather than away from it: then it is a
 * line of its own, from where the finger came down.
 */
export function drawLine(
  drafter: Drafter,
  { nodes, raw, start }: Pick<Drawing, 'nodes' | 'raw' | 'start'>,
  at: Point,
): DrawnLine {
  const line = traceLine(drafter, nodes, start, at);
  const joined = { ...line, start, joins: joinsOf(start, line.end) };
  if (!start || !line.plan[0]?.why) return joined;

  const alone = traceLine(drafter, [raw], null, at);
  if (!alone.plan.length || alone.plan[0].why) return joined;
  const shown = { ...alone, joins: joinsOf(alone.end) };
  // Until it is long enough it can still turn away from the wall, so what was drawn from there is kept
  if (alone.nodes.length < NODES_ON_ITS_OWN) return { ...shown, nodes: line.nodes, start };
  return { ...shown, start: null };
}

// ---- a wall in hand, before any line is drawn --------------------------------------------------------

/** Which way a wall carries on from the one it joins: straight on from its ends, and across it halfway, on the side of the pointer. One unit long. */
function directionFrom(joint: Point, wall: Segment, at: Point): Point {
  const length = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  const ux = (wall.x2 - wall.x1) / length;
  const uy = (wall.y2 - wall.y1) / length;
  const [first, second] = endsOf(wall);
  if (distance(joint, first) < 1) return [-ux, -uy];
  if (distance(joint, second) < 1) return [ux, uy];
  const side = (at[0] - joint[0]) * -uy + (at[1] - joint[1]) * ux < 0 ? -1 : 1;
  return [-uy * side, ux * side];
}

/** The piece that is shown under the mouse: a loose one, or one that carries on from the wall it would join. */
export function planLoosePiece(at: Point, joint: Joint | null): Segment {
  // No line has begun, so a joint is always at a wall
  if (!joint?.w) {
    return { x1: at[0] - PIECE_LENGTH / 2, y1: at[1], x2: at[0] + PIECE_LENGTH / 2, y2: at[1] };
  }
  const [ux, uy] = directionFrom(joint, joint.w, at);
  return {
    x1: joint[0],
    y1: joint[1],
    x2: joint[0] + ux * PIECE_LENGTH,
    y2: joint[1] + uy * PIECE_LENGTH,
  };
}
