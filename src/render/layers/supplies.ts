// Crates and wagons: on the ground with their rings, on their way down, and how long a siege crate still takes.
import type { Seen } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { NOBODY, RULES } from '../../sim.ts';
import type { Drop } from '../../sim/types.ts';
import { TAU, TWELVE_O_CLOCK } from '../maths.ts';
import { GOLD } from '../palette.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawCrate, drawContents } from '../pieces/crates.ts';
import { drawLabel } from '../pieces/label.ts';
import { PIECES, sizeOf } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';
import type { PieceName } from '../types.ts';

/** How thick a dial on a ring is, in map units. */
const DIAL = 9;
/** How high a crate is when its parachute comes into sight, and how far it sways up there. */
const FALLS_FROM = 230;
const SWAY = 12;

type SeenDrop = Seen<Drop>;

/** Supply drops on the ground: a ring to hold, with a dial like any other takeover. */
export function drawSupplyDrops(stage: Stage) {
  const { g, s } = stage;
  for (const drop of s.drops) {
    const radius = Sim.ringOf(drop);
    const hasLanded = s.t >= drop.at;
    const colour = ringColour(stage, drop);
    drawRing(stage, drop, radius, colour, hasLanded);
    if (drop.k === 'siege' && !hasLanded) drawSiegeCrateToCome(stage, drop, radius);
    if (drop.k === 'wagon' && drop.cap >= 1 && drop.capBy >= 0) drawWagonRoute(stage, drop, colour);
    else if (drop.cap > 0) drawOpeningDial(stage, drop, radius);
    g.globalAlpha = 1;
    if (hasLanded) drawLandedDrop(stage, drop);
  }
}

/** The colour of whoever has the ring to themselves, or whose hoard it is, or ink. */
function ringColour({ palette, colourOf }: Stage, { capBy: taker, mixed, own: hoarder = NOBODY }: SeenDrop) {
  if (taker >= 0 && !mixed) return colourOf(taker);
  return hoarder >= 0 ? colourOf(hoarder) : palette.ink;
}

/** The dotted ring round a drop, paler until it has landed. */
function drawRing({ g }: Stage, drop: SeenDrop, radius: number, colour: string, hasLanded: boolean) {
  g.globalAlpha = hasLanded ? 0.1 : 0.05;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(drop.x, drop.y, radius, 0, TAU);
  g.fill();
  g.globalAlpha = hasLanded ? 0.75 : 0.4;
  g.strokeStyle = colour;
  g.lineWidth = drop.k === 'siege' ? 5 : 3;
  g.setLineDash([3, 9]);
  g.beginPath();
  g.arc(drop.x, drop.y, radius, 0, TAU);
  g.stroke();
  g.setLineDash([]);
}

/** A golden dial for how soon a siege crate lands, and its picture until the crate itself is in sight. */
function drawSiegeCrateToCome({ g, s, palette }: Stage, drop: SeenDrop, radius: number) {
  const timeLeft = drop.at - s.t;
  g.globalAlpha = 0.9;
  g.strokeStyle = GOLD;
  drawDial(g, drop, radius, Math.max(0, 1 - timeLeft / RULES.final.fall));
  if (timeLeft > RULES.supply.fall) drawContents(g, drop.k, drop.x, drop.y, 26, palette.ink);
}

/** How far the opening of a crate is, or the hitching up to a wagon. */
function drawOpeningDial({ g, colourOf }: Stage, drop: SeenDrop, radius: number) {
  g.globalAlpha = drop.mixed ? 0.3 : 0.85;
  g.strokeStyle = colourOf(drop.capBy);
  drawDial(g, drop, radius, Math.min(1, drop.cap));
}

/** An arc on the ring from twelve o'clock on, for this share of it. */
function drawDial(g: CanvasRenderingContext2D, drop: SeenDrop, radius: number, share: number) {
  g.lineWidth = DIAL;
  g.lineCap = 'butt';
  g.beginPath();
  g.arc(drop.x, drop.y, radius, TWELVE_O_CLOCK, TWELVE_O_CLOCK + TAU * share);
  g.stroke();
  g.lineCap = 'round';
}

/** Where a wagon on the move is going, for whoever wants to be there first. */
function drawWagonRoute({ g, view }: Stage, wagon: SeenDrop, colour: string) {
  g.globalAlpha = 0.6;
  g.strokeStyle = colour;
  g.lineWidth = 6;
  g.setLineDash([1, 15]);
  g.lineDashOffset = view.calm ? 0 : -view.now * 16;
  g.beginPath();
  g.moveTo(wagon.x, wagon.y);
  for (const turn of wagon.wp || []) g.lineTo(turn[0], turn[1]);
  g.lineTo(wagon.tx!, wagon.ty!); // it is under way
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
}

/** The crate or wagon itself, or what a mission has in its place, with a picture of the contents if that has room for one. */
function drawLandedDrop({ g, palette, colourOf, lookOf, farScale }: Stage, drop: SeenDrop) {
  const look = lookOf(drop);
  if (look === drop.k) {
    drawCrate(g, drop, drop.x, drop.y, palette, 0);
    return;
  }
  const name = look as PieceName; // a look other than its own kind is a piece of the campaign's
  drawPiece(g, name, drop.x, drop.y, colourOf(drop.own ?? drop.capBy), palette, farScale);
  const { label } = PIECES[name];
  if (!label) return;
  const [labelX, labelY, labelSize] = label;
  const size = sizeOf(name) * farScale;
  drawContents(g, drop.k, drop.x + labelX * size, drop.y + labelY * size, labelSize * size, palette.ink);
}

/** Crates under their parachutes, swaying a little. */
export function drawFallingCrates(stage: Stage) {
  const { g, s, view, palette } = stage;
  for (const drop of s.drops) {
    const timeLeft = drop.at - s.t;
    if (s.t >= drop.at || timeLeft >= RULES.supply.fall) continue;
    const height = timeLeft / RULES.supply.fall;
    const sway = view.calm ? 0 : Math.sin(view.now * 1.7) * SWAY * height;
    drawCrate(g, drop, drop.x + sway, drop.y - FALLS_FROM * height, palette, 1);
  }
}

/** How long until a siege crate lands. */
export function drawSiegeCountdowns(stage: Stage) {
  const { g, s, view, palette, screenX, screenY } = stage;
  const { W: width, H: height } = view;
  for (const drop of s.drops) {
    if (drop.k !== 'siege' || s.t >= drop.at) continue;
    const x = screenX(drop.x);
    const y = screenY(drop.y + Sim.ringOf(drop)) + 22;
    if (x <= -40 || x >= width + 40 || y <= 0 || y >= height) continue;
    drawLabel(g, `Siege crate ${Math.ceil(drop.at - s.t)}`, x, y, palette.ink, palette.land, 0);
  }
}
