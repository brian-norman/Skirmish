// Drawing one building, a tower that is going up, and a crown.
import type { Site } from '../../campaign/types.ts';
import { GOLD } from '../palette.ts';
import type { Palette, PieceName } from '../types.ts';
import { PIECE_PATHS } from './inked-pieces.ts';
import { sizeOf } from './piece-looks.ts';

/** How thick the ink is round a piece and in it, in map units. */
const OUTLINE = 6;
const INNER_LINE = 4;

/** Where the top of a tower is before its first stone, and how much higher when it stands, on a tower of its usual size. */
const TOWER_FOOT = 22;
const TOWER_HEIGHT = 47;

/** A crown in gold, so it reads on every colour. */
export function drawCrown(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  palette: Palette,
) {
  g.save();
  g.translate(x, y);
  g.scale(radius / 10, radius / 10);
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
  g.strokeStyle = palette.ink;
  g.stroke();
  g.fillStyle = GOLD;
  g.fill();
  g.restore();
}

/** One piece. The campaign's own are bigger, with ink as thick as everyone's. */
export function drawPiece(
  g: CanvasRenderingContext2D,
  name: PieceName,
  x: number,
  y: number,
  fill: string,
  palette: Palette,
  scale = 1,
) {
  const { body, gap, line } = PIECE_PATHS[name];
  const size = sizeOf(name);
  g.save();
  g.translate(x, y);
  g.scale(scale * size, scale * size);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.fillStyle = fill;
  g.fill(body);
  g.lineWidth = OUTLINE / size;
  g.strokeStyle = palette.ink;
  g.stroke(body);
  g.fillStyle = palette.paper;
  g.fill(gap);
  g.lineWidth = INNER_LINE / size;
  g.stroke(line);
  g.restore();
}

/** A tower going up inside its scaffolding. The `k` of the site says how much of it stands. */
export function drawTowerInScaffolding(
  g: CanvasRenderingContext2D,
  { at: [x, y], k: built }: Site,
  fill: string,
  palette: Palette,
) {
  const size = sizeOf('tower');
  const top = TOWER_FOOT - TOWER_HEIGHT * built;
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = palette.ink;
  g.save();
  g.beginPath();
  g.rect(-30, top, 60, 60);
  g.clip();
  drawPiece(g, 'tower', 0, 0, fill, palette, 1 / size);
  g.restore();
  g.lineWidth = 2;
  g.beginPath();
  if (built < 1) {
    g.moveTo(-12, top);
    g.lineTo(12, top);
  }
  for (const postX of [-20, 20]) {
    g.moveTo(postX, 21);
    g.lineTo(postX, -26);
  }
  for (const plankY of [8, -7, -22]) {
    g.moveTo(-23, plankY);
    g.lineTo(23, plankY);
  }
  g.stroke();
  g.restore();
}
