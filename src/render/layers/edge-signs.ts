// Signs at the edge of the screen for what goes on beyond it. All in pixels of the screen.
import type { Seen } from '../../seen.ts';
import type { Drop, Struct } from '../../sim/types.ts';
import { TAU, TWELVE_O_CLOCK } from '../maths.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawContents } from '../pieces/crates.ts';
import { sizeOf } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';

/** How far signs stay from the sides of the screen, and from its top and bottom, where the page has its buttons. */
const FROM_SIDE = 34;
const CRATE_FROM_TOP = 150;
const CRATE_FROM_BOTTOM = 160;
const ATTACK_FROM_TOP = 120;
const ATTACK_FROM_BOTTOM = 130;

/** A crate may be this far off the screen before it has a sign. */
const CRATE_MARGIN = 20;
/** The radius of each sign. */
const CRATE_SIGN = 20;
const ATTACK_SIGN = 21;
/** The arrow on it: how far its tip and its base are from the middle, and half the angle between the corners of that base, in radians. */
const ARROW_TIP = 29;
const ARROW_BASE = 19;
const ARROW_ANGLE = 0.6;
/** How big a building is on its sign: this many times its size on the map. */
const PIECE_SCALE = 0.42;

/** This place, or the nearest to it that is this far from both ends. */
const keepBetween = (place: number, first: number, last: number) => Math.max(first, Math.min(last, place));

/** Supply drops off screen: a small picture at the edge, with an arrow that way. */
export function drawCrateDirections(stage: Stage) {
  const { s, view, screenX, screenY } = stage;
  const { W: width, H: height } = view;
  if (view.me === null) return;
  for (const drop of s.drops) {
    const isHoard = drop.own !== undefined && drop.own >= 0;
    if (isHoard && !drop.band?.length) continue; // a hoard is for finding
    const x = screenX(drop.x);
    const y = screenY(drop.y);
    const isInSight =
      x > -CRATE_MARGIN && x < width + CRATE_MARGIN && y > -CRATE_MARGIN && y < height + CRATE_MARGIN;
    if (isInSight) continue;
    const signX = keepBetween(x, FROM_SIDE, width - FROM_SIDE);
    const signY = keepBetween(y, CRATE_FROM_TOP, height - CRATE_FROM_BOTTOM);
    drawCrateSign(stage, drop, signX, signY, Math.atan2(y - signY, x - signX));
  }
}

/** The sign of one crate at this place, with an arrow at this angle and a dial if somebody is opening it. */
function drawCrateSign(
  { g, palette, colourOf }: Stage,
  drop: Seen<Drop>,
  x: number,
  y: number,
  angle: number,
) {
  g.fillStyle = palette.ink;
  g.beginPath();
  g.arc(x, y, CRATE_SIGN, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(x + Math.cos(angle) * ARROW_TIP, y + Math.sin(angle) * ARROW_TIP);
  for (const corner of [angle + ARROW_ANGLE, angle - ARROW_ANGLE]) {
    g.lineTo(x + Math.cos(corner) * ARROW_BASE, y + Math.sin(corner) * ARROW_BASE);
  }
  g.fill();
  drawContents(g, drop.k, x, y, 11, palette.land);
  if (drop.capBy < 0) return;
  g.strokeStyle = colourOf(drop.capBy);
  g.lineWidth = 5;
  g.beginPath();
  g.arc(x, y, CRATE_SIGN, TWELVE_O_CLOCK, TWELVE_O_CLOCK + TAU * Math.min(1, drop.cap));
  g.stroke();
}

/** Your buildings, and teammates' bases, under attack off screen: each at the edge, with its dial. */
export function drawAttackWarnings(stage: Stage) {
  const { s, view, isMate, screenX, screenY } = stage;
  const { W: width, H: height } = view;
  if (view.me === null) return;
  for (const struct of s.structs) {
    const isOurs = struct.o === view.me || (struct.k === 'base' && isMate(struct.o));
    if (!isOurs || struct.capBy < 0) continue;
    const x = screenX(struct.x);
    const y = screenY(struct.y);
    if (x > 0 && x < width && y > 0 && y < height) continue;
    const signX = keepBetween(x, FROM_SIDE, width - FROM_SIDE);
    const signY = keepBetween(y, ATTACK_FROM_TOP, height - ATTACK_FROM_BOTTOM);
    drawAttackSign(stage, struct, signX, signY);
  }
}

/** The sign of one building at this place, on the dial of its takeover. */
function drawAttackSign({ g, palette, colourOf, lookOf }: Stage, struct: Seen<Struct>, x: number, y: number) {
  g.fillStyle = palette.paper;
  g.beginPath();
  g.arc(x, y, ATTACK_SIGN, 0, TAU);
  g.fill();
  g.fillStyle = colourOf(struct.capBy);
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, ATTACK_SIGN, TWELVE_O_CLOCK, TWELVE_O_CLOCK + TAU * struct.cap);
  g.fill();
  const look = lookOf(struct);
  drawPiece(g, look, x, y, colourOf(struct.o), palette, PIECE_SCALE / sizeOf(look));
}
