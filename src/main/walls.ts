// Drawing a line of walls. What the player sees is worked out piece by piece just as the rules will build it.
import { Music } from '../music.ts';
import type { PlannedWall, WallGhost } from '../render/types.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Obstacle, Point, Rubble, Segment, Wall } from '../sim/types.ts';
import { mapX, mapY } from './camera.ts';
import { giveCommand, roundToTenth } from './commands.ts';
import { buzz } from './haptics.ts';
import { noteSlip } from './lesson-card.ts';
import { camera, hand, session, view } from './state.ts';
import type { Drawing, Joint } from './types.ts';

/** How far apart two places are. */
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Walls that are as good as yours. */
const friendlyWalls = () => session.state.walls.filter((w) => Sim.ally(session.state, w.o, session.mySeat));

/** Whether no other wall touches this end of `w`. */
const isLooseEnd = (walls: Wall[], w: Wall, x: number, y: number) =>
  !walls.some(
    (v) =>
      v !== w &&
      Math.abs(v.x1 - x) < 60 &&
      Math.abs(v.y1 - y) < 60 &&
      Sim.segDist(x, y, v.x1, v.y1, v.x2, v.y2) < 12,
  );

/** The ends of walls that a new one could join. */
export const looseEnds = () => {
  const walls = friendlyWalls();
  return walls.flatMap((w) =>
    (
      [
        [w.x1, w.y1],
        [w.x2, w.y2],
      ] satisfies Point[]
    ).filter((q) => isLooseEnd(walls, w, ...q)),
  );
};

/**
 * Where a line would join a wall near the pointer. Loose ends reach furthest: a second row beside a finished one must not be drawn into it.
 * `line` is what has been drawn so far.
 */
function findJoint(X: number, Y: number, touch: boolean, line: Point[] = []): Joint | null {
  const walls = friendlyWalls();
  const young = line.length < 4;
  const reach = Math.max(28, Math.min(48, (touch ? 30 : 20) / camera.z));
  let best: Joint | null = null;
  let least = reach;
  const offer = (d: number, x: number, y: number, w?: Wall) => {
    if (d < least) {
      least = d;
      best = [x, y];
      best.w = w;
    }
  };
  if (!young) offer(distance(line[0], [X, Y]), ...line[0]); // round to its own beginning
  for (const w of walls) {
    if (
      Sim.segDist(X, Y, w.x1, w.y1, w.x2, w.y2) >= reach ||
      (line.length && young && Sim.segDist(...line[0], w.x1, w.y1, w.x2, w.y2) < 12)
    ) {
      continue;
    } // not straight back to where it set out from
    for (const [x, y] of [
      [w.x1, w.y1],
      [w.x2, w.y2],
    ]) {
      offer(distance([x, y], [X, Y]) * (isLooseEnd(walls, w, x, y) ? 1 : 1.8), x, y, w);
    }
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const k = Math.max(0, Math.min(1, ((X - w.x1) * dx + (Y - w.y1) * dy) / (dx * dx + dy * dy || 1)));
    const x = w.x1 + dx * k;
    const y = w.y1 + dy * k;
    offer(distance([x, y], [X, Y]) * 2, x, y, w);
  }
  return best;
}

/**
 * The rules want a little room between walls that meet at a sharp angle or halfway along, so a piece that joins one may stop just short.
 * Nobody fits through what is left. laid: the pieces before it. start, end: whether it joins something there. Null when no shorter piece fits.
 */
function fitBetweenWalls(w: Segment, laid: Segment[], start: unknown, end: unknown): Segment | null {
  const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  const u = (w.x2 - w.x1) / l;
  const v = (w.y2 - w.y1) / l;
  for (let sum = 3; sum <= 24; sum += 3) {
    for (let a = 0; a <= sum; a += 3) {
      const b = sum - a;
      if (a > 12 || b > 12 || (a && !start) || (b && !end) || l - sum < 10) continue;
      const q = {
        x1: roundToTenth(w.x1 + u * a),
        y1: roundToTenth(w.y1 + v * a),
        x2: roundToTenth(w.x2 - u * b),
        y2: roundToTenth(w.y2 - v * b),
      };
      if (!Sim.wallBlockedAt(session.state, session.mySeat, q, laid)) return q;
    }
  }
  return null;
}

/**
 * The pieces between these places, each as the rules would build it after those before it, or with the reason why not. start, end: the walls
 * the line joins, or null.
 */
function planWalls(nodes: Point[], start: Joint | null, end: Joint | null): PlannedWall[] {
  let left = session.state.players[session.mySeat].inv.wall;
  const laid: Segment[] = [];
  return nodes.slice(1).map((n, i) => {
    let w: PlannedWall = {
      x1: roundToTenth(nodes[i][0]),
      y1: roundToTenth(nodes[i][1]),
      x2: roundToTenth(n[0]),
      y2: roundToTenth(n[1]),
    };
    let why: Obstacle = Sim.wallBlockedAt(session.state, session.mySeat, w, laid);
    const first = start && !i;
    const last = end && i === nodes.length - 2;
    if (why && (first || last)) {
      const q = fitBetweenWalls(w, laid, first, last);
      if (q) {
        w = q;
        why = '';
      }
    }
    w.why = why || (left-- > 0 ? '' : 'Out of walls');
    if (!w.why) laid.push(w);
    return w;
  });
}

/** Begins a line of walls at this place on the screen. */
export function startLine(x: number, y: number, touch: boolean): Drawing {
  const raw: Point = [mapX(x), mapY(y)];
  const start = findJoint(...raw, touch);
  return { nodes: [start || raw], raw, start, touch };
}

/**
 * Takes a line on to the pointer, like a metro line; pull back to undo. The last piece swings with the pointer, and joins a wall that is near
 * unless that puts it in the way.
 */
function traceLine(nodes: Point[], start: Joint | null, at: Point, touch: boolean) {
  const N = [...nodes];
  const L = RULES.wall.length;
  for (let i = 0; i < 40; i++) {
    const a = N[N.length - 1];
    const b = N[N.length - 2];
    if (b && distance(b, at) < L * 0.6) {
      N.pop();
      continue;
    }
    const d = distance(a, at);
    if (d < L) break;
    N.push([a[0] + ((at[0] - a[0]) / d) * L, a[1] + ((at[1] - a[1]) / d) * L]);
  }
  const end = findJoint(...at, touch, N);
  const tip = N[N.length - 1];
  const far = distance(tip, at);
  const free: Point[] =
    far > L / 2 ? [...N, [tip[0] + ((at[0] - tip[0]) / far) * L, tip[1] + ((at[1] - tip[1]) / far) * L]] : N;
  if (end) {
    const base = N.length > 1 && distance(tip, end) < L / 2 ? N.slice(0, -1) : N;
    const a = base[base.length - 1];
    const d = distance(a, end);
    const n = Math.ceil(d / (L * 1.08));
    if (d >= L / 2 && (base.length > 1 || distance(end, at) < distance(a, at))) {
      const plan = planWalls(
        [
          ...base,
          ...Array.from({ length: n }, (_, i): Point => [
            a[0] + ((end[0] - a[0]) * (i + 1)) / n,
            a[1] + ((end[1] - a[1]) * (i + 1)) / n,
          ]),
        ],
        start,
        end,
      );
      if (!plan.slice(base.length - 1).some((w) => w.why)) return { N, plan, end };
    }
  }
  return { N, plan: planWalls(free, start, null), end: null };
}

/** Draws the line on to this place on the screen. Only while a line is being drawn, so there is a `press` with all of `Drawing`. */
export function extendLine(x: number, y: number) {
  const at: Point = [mapX(x), mapY(y)];
  const ghost = {
    k: 'wall',
    plan: [],
    joins: hand.press!.start ? [hand.press!.start] : [],
    why: '',
    sx: x,
    sy: y,
  } satisfies WallGhost;
  if (!hand.press!.tray && !hand.press!.drew && Math.hypot(x - hand.press!.sx, y - hand.press!.sy) < 12) {
    view.ghost = ghost;
    return;
  } // still a tap
  let way = traceLine(hand.press!.nodes!, hand.press!.start!, at, hand.press!.touch);
  let start: Joint | null = hand.press!.start!; // it can be null, but is there
  hand.press!.nodes = way.N;
  if (start && way.plan[0]?.why) {
    const own = traceLine([hand.press!.raw!], null, at, hand.press!.touch); // along a wall rather than away from it: then it is a line of its own
    if (own.plan.length && !own.plan[0].why) {
      way = own;
      start = null;
      if (own.N.length > 2) {
        hand.press!.nodes = own.N;
        hand.press!.start = null;
      }
    }
  }
  const { plan, end } = way;
  const n = plan.length * 2 + (end ? 1 : 0);
  if (plan.length) hand.press!.drew = true;
  if (hand.press!.n !== n) {
    if (hand.press!.n) {
      Music.touch('button');
      buzz(end ? 14 : 5);
    }
    hand.press!.n = n;
  }
  view.ghost = {
    ...ghost,
    plan,
    joins: [start, end].filter(Boolean) as Joint[], // null is gone
    why: plan.length ? plan[plan.length - 1].why! : '', // `planWalls` tells it of each
  };
}

/** Shows a wall in hand under the mouse. */
export function previewWall(x: number, y: number) {
  // in hand under the mouse: a loose piece, or one that carries on from the wall it would join
  const X = mapX(x);
  const Y = mapY(y);
  const L = RULES.wall.length;
  const J = findJoint(X, Y, false);
  let plan = [{ x1: X - L / 2, y1: Y, x2: X + L / 2, y2: Y }];
  if (J) {
    const w = J.w!; // no line has begun, so it is a wall
    const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const u = (w.x2 - w.x1) / l;
    const v = (w.y2 - w.y1) / l;
    const side = (X - J[0]) * -v + (Y - J[1]) * u < 0 ? -1 : 1;
    const [a, b] =
      distance(J, [w.x1, w.y1]) < 1
        ? [-u, -v]
        : distance(J, [w.x2, w.y2]) < 1
          ? [u, v]
          : [-v * side, u * side];
    plan = [{ x1: J[0], y1: J[1], x2: J[0] + a * L, y2: J[1] + b * L }];
  }
  view.ghost = { k: 'wall', plan, joins: J ? [J] : [] };
}

/** Builds the line that was drawn. */
export function layWalls() {
  // one line, and the tray lets go, as it does after a building, so that nobody draws walls who means to pick up troops
  const plan = (view.ghost as WallGhost | null)?.plan || []; // with walls in hand it is no other
  const ok = plan.filter((w) => !w.why).map((w) => [w.x1, w.y1, w.x2, w.y2].map(roundToTenth) as Rubble); // still four numbers
  view.ghost = null;
  if (!ok.length) {
    if (plan.length) {
      noteSlip('spot', plan[0].why);
      Music.touch('no');
      buzz([10, 40, 10]);
    }
    return;
  } // refused, or pulled back to nothing: try again
  Music.touch('bricks', ok.length);
  buzz(18);
  hand.tool = null;
  for (let i = 0; i < ok.length; i += 20) giveCommand(['wall', ok.slice(i, i + 20)]);
}
