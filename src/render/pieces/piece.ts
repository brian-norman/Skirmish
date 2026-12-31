// Drawing one building, a tower that is going up, and a crown.
import type { Site } from '../../campaign/types.ts';
import { GOLD } from '../palette.ts';
import type { Palette, PieceName } from '../types.ts';
import { PIECE_PATHS } from './inked-pieces.ts';
import { PIECES } from './piece-looks.ts';

/** A crown in gold, so it reads on every colour. */
export function drawCrown(g: CanvasRenderingContext2D, x: number, y: number, r: number, P: Palette) {
  g.save();
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.beginPath();
  g.moveTo(-10, 6);
  g.lineTo(-11, -5);
  g.lineTo(-5, 0);
  g.lineTo(0, -9);
  g.lineTo(5, 0);
  g.lineTo(11, -5);
  g.lineTo(10, 6);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.strokeStyle = P.ink;
  g.stroke();
  g.fillStyle = GOLD;
  g.fill();
  g.restore();
}

/** One piece. The campaign's own are bigger, with ink as thick as everyone's. */
export function drawPiece(
  g: CanvasRenderingContext2D,
  k: PieceName,
  x: number,
  y: number,
  fill: string,
  P: Palette,
  scale = 1,
) {
  const { body, gap, line } = PIECE_PATHS[k];
  const n = PIECES[k].size || 1;
  scale *= n;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = fill;
  g.fill(body);
  g.lineWidth = 6 / n;
  g.strokeStyle = P.ink;
  g.stroke(body);
  g.fillStyle = P.paper;
  g.fill(gap);
  g.lineWidth = 4 / n;
  g.stroke(line);
  g.restore();
}

/** A tower going up inside its scaffolding. `k`: how much of it stands. */
export function drawTowerInScaffolding(
  g: CanvasRenderingContext2D,
  { at: [x, y], k }: Site,
  fill: string,
  P: Palette,
) {
  const { size } = PIECES.tower as { size: number }; // it has one
  const top = 22 - 47 * k;
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = P.ink;
  g.save();
  g.beginPath();
  g.rect(-30, top, 60, 60);
  g.clip();
  drawPiece(g, 'tower', 0, 0, fill, P, 1 / size);
  g.restore();
  g.lineWidth = 2;
  g.beginPath();
  if (k < 1) {
    g.moveTo(-12, top);
    g.lineTo(12, top);
  }
  for (const i of [-20, 20]) {
    g.moveTo(i, 21);
    g.lineTo(i, -26);
  }
  for (const j of [8, -7, -22]) {
    g.moveTo(-23, j);
    g.lineTo(23, j);
  }
  g.stroke();
  g.restore();
}
