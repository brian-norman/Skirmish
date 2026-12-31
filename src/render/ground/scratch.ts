// The canvases that the drawing keeps to work on, one of each for the page, and two small pictures of light. They are made while this file loads,
// so Node cannot load it, nor whatever imports it.
import { GLOOM_CELL, TILE_SIZE } from './tile-size.ts';

/** The sheet of land for `paintGround`, before it is laid on the water. */
export const landSheet = document.createElement('canvas');

/** The plain ground round an explosion by night. */
export const flashCanvas = document.createElement('canvas');

/** A round patch that fades from its middle: colours at shares of the way out. */
const fadingSpot = (stops: [at: number, colour: string][], c = document.createElement('canvas')) => {
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, v] of stops) r.addColorStop(k, v);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return c;
};

/** What a light takes away from the darkness. */
export const LIGHT_HOLE = fadingSpot([
  [0, '#000'],
  [0.72, 'rgba(0,0,0,.92)'],
  [1, 'rgba(0,0,0,0)'],
]);

/** What it adds: its warm colour. */
export const LAMP_GLOW = fadingSpot([
  [0, 'rgba(255,196,84,.5)'],
  [0.7, 'rgba(255,196,84,.2)'],
  [1, 'rgba(255,196,84,0)'],
]);

/** The darkness over the whole screen, small. */
export const screenGloom = document.createElement('canvas');

/** The darkness over one tile, small, and a pixel wider all round. */
export const tileGloom = document.createElement('canvas');
tileGloom.width = tileGloom.height = TILE_SIZE / GLOOM_CELL + 2;
