// Drawing one crate, and the small pictures of what is in them.
import type { DropKind } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import { GOLD } from '../palette.ts';
import type { CrateLook, Palette, Picture } from '../types.ts';
import { PIECE_PATHS } from './inked-pieces.ts';
import { PIECES } from './piece-looks.ts';

// ---- what is in them -----------------------------------------------------------

/** Dark ink that reads on gold and on white, by day and by night. */
const DARK_INK = '#1d1d1b';

/** The four ways out from a middle, for a cross hair. */
const FOUR_WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Each picture, drawn 10 units to every side of (0, 0). The path is empty, and the colours and round lines of 2.6 are set. */
const PICTURES: Record<Picture, (g: CanvasRenderingContext2D) => void> = {
  reinforce: threeTroops,
  strike: smallBomb,
  aim: crossHair,
  rush: twoChevrons,
  siege: sledgehammer,
  wagon: smallWagon,
  turncoat: twoArrows,
};

/** Three troops, for reinforcements. */
function threeTroops(g: CanvasRenderingContext2D) {
  for (const [x, y] of [
    [0, -5],
    [-5.5, 4],
    [5.5, 4],
  ]) {
    g.moveTo(x + 3.7, y);
    g.arc(x, y, 3.7, 0, TAU);
  }
  g.fill();
}

/** A falling bomb, for an airstrike. */
function smallBomb(g: CanvasRenderingContext2D) {
  g.rotate(((PIECES.strike.turn || 0) * Math.PI) / 180);
  g.scale(0.4, 0.4);
  g.lineWidth = 3;
  g.fill(PIECE_PATHS.strike.body);
  g.stroke(PIECE_PATHS.strike.body);
}

/** A cross hair, where one will land. */
function crossHair(g: CanvasRenderingContext2D) {
  g.arc(0, 0, 5, 0, TAU);
  for (const [x, y] of FOUR_WAYS) {
    g.moveTo(x * 3, y * 3);
    g.lineTo(x * 9, y * 9);
  }
  g.stroke();
}

/** Two chevrons, for double time. */
function twoChevrons(g: CanvasRenderingContext2D) {
  for (const x of [-6, 1]) {
    g.moveTo(x, -6);
    g.lineTo(x + 6, 0);
    g.lineTo(x, 6);
  }
  g.stroke();
}

/** A sledgehammer, for siege power. */
function sledgehammer(g: CanvasRenderingContext2D) {
  g.lineWidth = 3.4;
  g.moveTo(-8, 8);
  g.lineTo(3, -3);
  g.stroke();
  g.beginPath();
  g.moveTo(-2, -6);
  g.lineTo(3, -10);
  g.lineTo(10, -3);
  g.lineTo(6, 2);
  g.closePath();
  g.fill();
  g.stroke();
}

/** A wagon with its shaft and two wheels. */
function smallWagon(g: CanvasRenderingContext2D) {
  g.lineWidth = 2.8;
  g.rect(-9, -6, 15, 8);
  g.moveTo(6, 0);
  g.lineTo(10, -4);
  g.stroke();
  g.beginPath();
  for (const wheelX of [-5.5, 2.5]) {
    g.moveTo(wheelX + 3, 5);
    g.arc(wheelX, 5, 3, 0, TAU);
  }
  g.fill();
}

/** One arrow each way, for troops who change sides. */
function twoArrows(g: CanvasRenderingContext2D) {
  g.moveTo(-8, -3.5);
  g.lineTo(7, -3.5);
  g.moveTo(3, -7.5);
  g.lineTo(7, -3.5);
  g.lineTo(3, 0.5);
  g.moveTo(8, 4);
  g.lineTo(-7, 4);
  g.moveTo(-3, 0);
  g.lineTo(-7, 4);
  g.lineTo(-3, 8);
  g.stroke();
}

/** What is in a crate, as a small picture. `aim` marks where an airstrike will land. */
export function drawContents(
  g: CanvasRenderingContext2D,
  picture: Picture,
  x: number,
  y: number,
  radius: number,
  colour: string,
) {
  g.save();
  g.translate(x, y);
  g.scale(radius / 10, radius / 10);
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineWidth = 2.6;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  PICTURES[picture](g);
  g.restore();
}

/** The same picture by itself, for the rules page. */
export const contents = (picture: Picture): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!; // no canvas of ours is asked for anything else
  canvas.height = 96;
  canvas.width = 96;
  drawContents(g, picture, 48, 48, 30, DARK_INK);
  return canvas;
};

// ---- crates --------------------------------------------------------------------

/** How many times as big a siege crate is. */
const SIEGE_SIZE = 1.75;
/** How thick the ink round a crate is, in map units. */
const OUTLINE = 4.5;

/** A crate, under its parachute while it falls. `height`: 1 high in the air, 0 on the ground. */
export function drawCrate(
  g: CanvasRenderingContext2D,
  crate: CrateLook,
  x: number,
  y: number,
  palette: Palette,
  height: number,
) {
  if (crate.k === 'wagon' && !crate.box) {
    drawWagon(g, x, y, palette, height);
    return;
  }
  if (crate.k === 'siege' && !crate.grown) {
    g.save();
    g.translate(x, y);
    g.scale(SIEGE_SIZE, SIEGE_SIZE);
    drawCrate(g, { k: crate.k, grown: true }, 0, 0, palette, height);
    g.restore();
    return;
  }
  if (height > 0) drawParachute(g, x, y, palette);
  if (!height) drawCrateShadow(g, x, y, palette);
  g.fillStyle = crate.k === 'siege' ? GOLD : palette.paper;
  g.strokeStyle = palette.ink;
  g.lineWidth = OUTLINE;
  g.beginPath();
  g.roundRect(x - 15, y - 15, 30, 30, 5);
  g.fill();
  g.stroke();
  drawContents(g, crate.k, x, y, 9, crate.k === 'siege' ? DARK_INK : palette.ink);
}

/** A crate of troops on two wheels. */
function drawWagon(g: CanvasRenderingContext2D, x: number, y: number, palette: Palette, height: number) {
  drawCrate(g, { k: 'reinforce', box: true }, x, y - 5, palette, height);
  g.fillStyle = palette.paper;
  g.strokeStyle = palette.ink;
  g.lineWidth = OUTLINE;
  g.beginPath();
  for (const wheelX of [-13, 13]) {
    g.moveTo(x + wheelX + 7, y + 13);
    g.arc(x + wheelX, y + 13, 7, 0, TAU);
  }
  g.fill();
  g.stroke();
}

/** The parachute over a crate at this place, and its lines. */
function drawParachute(g: CanvasRenderingContext2D, x: number, y: number, palette: Palette) {
  const hemY = y - 46;
  g.strokeStyle = palette.ink;
  g.lineWidth = 2;
  g.beginPath();
  for (const lineX of [-24, -8, 8, 24]) {
    g.moveTo(x + lineX, hemY);
    g.lineTo(x + lineX * 0.35, y - 12);
  }
  g.stroke();
  g.fillStyle = palette.paper;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, hemY, 26, Math.PI, TAU);
  g.quadraticCurveTo(x + 17, hemY - 7, x + 9, hemY);
  g.quadraticCurveTo(x, hemY - 7, x - 9, hemY);
  g.quadraticCurveTo(x - 17, hemY - 7, x - 26, hemY);
  g.closePath();
  g.fill();
  g.stroke();
}

/** The shadow of a crate on the ground, away from the light. */
function drawCrateShadow(g: CanvasRenderingContext2D, x: number, y: number, palette: Palette) {
  g.globalAlpha = palette.shade * 1.3;
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(x - 10, y - 6, 32, 32, 6);
  g.fill();
  g.globalAlpha = 1;
}

/** What a crate or wagon is called when somebody opens it. */
export const CRATE_NAMES: Record<DropKind, string> = {
  wagon: 'Wagon home',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};
