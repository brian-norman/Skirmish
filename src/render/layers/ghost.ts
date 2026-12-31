// Something about to be built, and why it cannot be.
import { RULES } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawContents } from '../pieces/crates.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { PieceGhost, PlannedWall } from '../types.ts';

/** How far above the finger the words are, in pixels. */
const WORDS_ABOVE = 48;

/** Something about to be built, and with walls in hand the ends that they could join. */
export function drawGhost(stage: Stage) {
  const { ghost, ends } = stage.view;
  if (ghost?.k === 'strike') drawTarget(stage, ghost);
  else if (ghost && ghost.k !== 'wall') drawPieceInHand(stage, ghost, ghost.k);
  if (ghost?.k === 'wall') for (const wall of ghost.plan) drawPlannedWall(stage, wall);
  for (const end of ends || []) drawLooseEnd(stage, end);
  if (ghost?.k === 'wall') for (const joint of ghost.joins) drawJoint(stage, joint);
}

/** Where an airstrike would land, and all that it would hit. */
function drawTarget({ g, view, palette, colourOf }: Stage, { x, y, why }: PieceGhost) {
  const colour = why ? palette.no : colourOf(view.me!);
  g.globalAlpha = 0.22;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, RULES.strike.r, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = colour;
  g.lineWidth = 4;
  g.stroke();
  drawContents(g, 'aim', x, y, 26, colour);
}

/** A building in hand, on the ground that it would do something for: a castle's reach, or how near one must be to take it. */
function drawPieceInHand(
  { g, view, palette, colourOf }: Stage,
  { x, y, why }: PieceGhost,
  kind: 'barracks' | 'castle',
) {
  const rules: { aura?: number; attackRadius: number } = RULES[kind];
  const colour = why ? palette.no : colourOf(view.me!);
  g.globalAlpha = 0.14;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, rules.aura || rules.attackRadius, 0, TAU);
  g.fill();
  g.globalAlpha = why ? 0.45 : 0.9;
  drawPiece(g, kind, x, y, why ? palette.none : colour, palette);
  g.globalAlpha = 1;
}

/** One piece of a line of walls in hand, thin where it cannot be. */
function drawPlannedWall({ g, view, palette, colourOf }: Stage, wall: Readonly<PlannedWall>) {
  g.globalAlpha = wall.why ? 0.5 : 0.85;
  g.strokeStyle = wall.why ? palette.no : colourOf(view.me!);
  g.lineWidth = wall.why ? 3 : 8;
  g.beginPath();
  g.moveTo(wall.x1, wall.y1);
  g.lineTo(wall.x2, wall.y2);
  g.stroke();
  g.globalAlpha = 1;
}

/** With walls in hand: a dot on a loose end, with a radius of at least 5 pixels on the screen. */
function drawLooseEnd({ g, view, palette, colourOf, isOnScreen }: Stage, [x, y]: Readonly<Point>) {
  const { z: zoom } = view.cam;
  if (!isOnScreen(x, y, 10)) return;
  g.beginPath();
  g.arc(x, y, Math.max(6, 5 / zoom), 0, TAU);
  g.fillStyle = palette.land;
  g.fill();
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = Math.max(2.5, 2 / zoom);
  g.stroke();
}

/** A ring where the line joins a wall that stands. */
function drawJoint({ g, view, palette }: Stage, [x, y]: Readonly<Point>) {
  const { z: zoom } = view.cam;
  g.beginPath();
  g.arc(x, y, Math.max(13, 11 / zoom), 0, TAU);
  g.strokeStyle = palette.ink;
  g.lineWidth = Math.max(3, 2.5 / zoom);
  g.stroke();
}

/** Why it cannot be built there, in words over the finger. */
export function drawGhostRefusal(stage: Stage) {
  const { g, view, palette } = stage;
  const { ghost } = view;
  if (!ghost?.why || ghost.sx === undefined) return;
  drawLabel(g, ghost.why, ghost.sx, ghost.sy - WORDS_ABOVE, palette.no, '#fff', view.W);
}
