// Drawing one crate, and the small pictures of what is in them.
import type { DropKind } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import { GOLD } from '../palette.ts';
import type { CrateLook, Palette, Picture } from '../types.ts';
import { PIECE_PATHS } from './inked-pieces.ts';
import { PIECES } from './piece-looks.ts';

/** What is in a crate, as a small picture. `aim` marks where an airstrike will land. */
export function drawContents(
  g: CanvasRenderingContext2D,
  k: Picture,
  x: number,
  y: number,
  r: number,
  c: string,
) {
  g.save();
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.fillStyle = g.strokeStyle = c;
  g.lineWidth = 2.6;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (k === 'reinforce') {
    for (const [i, j] of [
      [0, -5],
      [-5.5, 4],
      [5.5, 4],
    ]) {
      g.moveTo(i + 3.7, j);
      g.arc(i, j, 3.7, 0, TAU);
    }
    g.fill();
  } else if (k === 'strike') {
    g.rotate((PIECES.strike.turn! * Math.PI) / 180);
    g.scale(0.4, 0.4);
    g.lineWidth = 3;
    g.fill(PIECE_PATHS.strike.body);
    g.stroke(PIECE_PATHS.strike.body);
  } else if (k === 'aim') {
    g.arc(0, 0, 5, 0, TAU);
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      g.moveTo(i * 3, j * 3);
      g.lineTo(i * 9, j * 9);
    }
    g.stroke();
  } else if (k === 'rush') {
    for (const i of [-6, 1]) {
      g.moveTo(i, -6);
      g.lineTo(i + 6, 0);
      g.lineTo(i, 6);
    }
    g.stroke();
  } else if (k === 'siege') {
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
  } // a sledgehammer
  else if (k === 'wagon') {
    g.lineWidth = 2.8;
    g.rect(-9, -6, 15, 8);
    g.moveTo(6, 0);
    g.lineTo(10, -4);
    g.stroke();
    g.beginPath();
    for (const i of [-5.5, 2.5]) {
      g.moveTo(i + 3, 5);
      g.arc(i, 5, 3, 0, TAU);
    }
    g.fill();
  } else {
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
  g.restore();
}

/** The same picture by itself, for the rules page. */
export const contents = (k: Picture): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  c.width = c.height = 96;
  drawContents(g, k, 48, 48, 30, '#1d1d1b');
  return c;
};

/** A crate, under its parachute while it falls. `up`: 1 high in the air, 0 on the ground. */
export function drawCrate(
  g: CanvasRenderingContext2D,
  d: CrateLook,
  x: number,
  y: number,
  P: Palette,
  up: number,
) {
  if (d.k === 'wagon' && !d.box) {
    drawCrate(g, { k: 'reinforce', box: true }, x, y - 5, P, up);
    g.fillStyle = P.paper;
    g.strokeStyle = P.ink;
    g.lineWidth = 4.5;
    g.beginPath();
    for (const i of [-13, 13]) {
      g.moveTo(x + i + 7, y + 13);
      g.arc(x + i, y + 13, 7, 0, TAU);
    }
    g.fill();
    g.stroke();
    return;
  }
  if (d.k === 'siege' && !d.grown) {
    g.save();
    g.translate(x, y);
    g.scale(1.75, 1.75);
    drawCrate(g, { k: d.k, grown: true }, 0, 0, P, up);
    g.restore();
    return;
  }
  if (up > 0) {
    const h = y - 46;
    g.strokeStyle = P.ink;
    g.lineWidth = 2;
    g.beginPath();
    for (const i of [-24, -8, 8, 24]) {
      g.moveTo(x + i, h);
      g.lineTo(x + i * 0.35, y - 12);
    }
    g.stroke();
    g.fillStyle = P.paper;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, h, 26, Math.PI, TAU);
    g.quadraticCurveTo(x + 17, h - 7, x + 9, h);
    g.quadraticCurveTo(x, h - 7, x - 9, h);
    g.quadraticCurveTo(x - 17, h - 7, x - 26, h);
    g.closePath();
    g.fill();
    g.stroke();
  }
  if (!up) {
    g.globalAlpha = P.shade * 1.3;
    g.fillStyle = '#000';
    g.beginPath();
    g.roundRect(x - 10, y - 6, 32, 32, 6);
    g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = d.k === 'siege' ? GOLD : P.paper;
  g.strokeStyle = P.ink;
  g.lineWidth = 4.5;
  g.beginPath();
  g.roundRect(x - 15, y - 15, 30, 30, 5);
  g.fill();
  g.stroke();
  drawContents(g, d.k, x, y, 9, d.k === 'siege' ? '#1d1d1b' : P.ink);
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
