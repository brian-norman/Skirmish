// Drawing a line of walls. What the player sees is worked out piece by piece just as the rules will build it (wall-plan.ts).
import { Music } from '../music.ts';
import type { WallGhost } from '../render/types.ts';
import type { Point, Rubble } from '../sim/types.ts';
import { mapX, mapY } from './camera.ts';
import { giveCommand, roundToTenth } from './commands.ts';
import { buzz } from './haptics.ts';
import { refuse } from './refusal.ts';
import { camera, hand, session, view } from './state.ts';
import type { Drawing, Press } from './types.ts';
import type { Drafter } from './wall-plan.ts';
import { drawLine, findJoint, findLooseEnds, planLoosePiece } from './wall-plan.ts';

/** Pixels that a finger moves before it draws. Until then it is still a tap. */
const TAP_PX = 12;
/** How long the hand feels it, in milliseconds. */
const PIECE_BUZZ = 5;
const JOINT_BUZZ = 14;
const BUILT_BUZZ = 18;
/** The most walls in one command. */
const WALLS_PER_COMMAND = 20;

/** We ourselves, drawing on the map as it is on the screen. */
const drafter = (touch: boolean): Drafter => ({
  state: session.state,
  seat: session.mySeat,
  zoom: camera.z,
  touch,
});

/** The ends of walls that a new one could join. */
export const looseEnds = () => findLooseEnds(session.state, session.mySeat);

/** Begins a line of walls at this place on the screen. */
export function startLine(x: number, y: number, touch: boolean): Drawing {
  const raw: Point = [mapX(x), mapY(y)];
  const start = findJoint(drafter(touch), raw);
  return { nodes: [start || raw], raw, start, touch };
}

/** Lets the player hear and feel every piece that the line gains or loses, and most of all that it joins a wall. */
function feelLength(press: Press, pieces: number, isJoined: boolean) {
  const length = pieces * 2 + (isJoined ? 1 : 0);
  if (press.n === length) return;
  if (press.n) {
    Music.touch('button');
    buzz(isJoined ? JOINT_BUZZ : PIECE_BUZZ);
  }
  press.n = length;
}

/** Draws the line on to this place on the screen. */
export function extendLine(x: number, y: number) {
  // Only while a line is being drawn, so there is a press with all of `Drawing`
  const press = hand.press as Press & Drawing;
  const ghost = {
    k: 'wall',
    plan: [],
    joins: press.start ? [press.start] : [],
    why: '',
    sx: x,
    sy: y,
  } satisfies WallGhost;
  if (!press.tray && !press.drew && Math.hypot(x - press.sx, y - press.sy) < TAP_PX) {
    view.ghost = ghost;
    return;
  }

  const { nodes, start, plan, end, joins } = drawLine(drafter(press.touch), press, [mapX(x), mapY(y)]);
  press.nodes = nodes;
  press.start = start;
  if (plan.length) press.drew = true;
  feelLength(press, plan.length, end !== null);
  view.ghost = { ...ghost, plan, joins, why: plan.at(-1)?.why ?? '' };
}

/** Shows a wall in hand under the mouse. */
export function previewWall(x: number, y: number) {
  const at: Point = [mapX(x), mapY(y)];
  const joint = findJoint(drafter(false), at);
  view.ghost = { k: 'wall', plan: [planLoosePiece(at, joint)], joins: joint ? [joint] : [] };
}

/**
 * Builds the line that was drawn. The tray lets go after one, as it does after a building, so that nobody draws walls who means to pick up
 * troops.
 */
export function layWalls() {
  // With walls in hand it is no other
  const plan = view.ghost?.k === 'wall' ? view.ghost.plan : [];
  const allowed = plan
    .filter((piece) => !piece.why)
    .map((piece): Rubble => [
      roundToTenth(piece.x1),
      roundToTenth(piece.y1),
      roundToTenth(piece.x2),
      roundToTenth(piece.y2),
    ]);
  view.ghost = null;
  if (!allowed.length) {
    // Refused, or pulled back to nothing: try again
    if (plan.length) refuse('spot', plan[0].why);
    return;
  }
  Music.touch('bricks', allowed.length);
  buzz(BUILT_BUZZ);
  hand.tool = null;
  for (let i = 0; i < allowed.length; i += WALLS_PER_COMMAND) {
    giveCommand(['wall', allowed.slice(i, i + WALLS_PER_COMMAND)]);
  }
}
