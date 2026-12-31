// Painting what lies on the land: hills and forests.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import type { Box, Palette, Terrace } from '../types.ts';
import { paintCountryside } from './countryside.ts';
import { FIR_PARTS, reliefOf, treesOf } from './landforms.ts';

/**
 * The country, hills and forests. `box` is the part of the map to draw: what lies outside it is left out. From far off (`z`) the small things cannot
 * be seen, and are left out too.
 */
export function paintLand(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  P: Palette,
  z: number,
  [x0, y0, x1, y1]: Box,
) {
  const near = z > 0.45;
  const by = <Spot extends readonly number[]>(l: Spot[], d: number) =>
    l.filter((q) => q[0] > x0 - d && q[0] < x1 + d && q[1] > y0 - d && q[1] < y1 + d);
  const round = <Ring extends Circle | Terrace>(l: Ring[]) =>
    l.filter(([x, y, r]) => x + r > x0 - 24 && x - r < x1 + 24 && y + r > y0 - 24 && y - r < y1 + 24); // from far off the small things cannot be seen, and cost time
  const ring = (x: number, y: number, r: number) => {
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, TAU);
  };
  if (s.woods.length || s.hills.length || s.lakes.length) paintCountryside(g, s, P);
  if (s.hills.length) {
    const { steps, tufts } = reliefOf(s.hills);
    steps.forEach((q, i) => {
      const rings = round(q.rings);
      if (!rings.length) return;
      g.globalAlpha = P.shade;
      g.fillStyle = '#000';
      g.beginPath();
      for (const [x, y, R, h] of rings) ring(x + h * 0.7, y + h * 1.5, R);
      g.fill();
      g.globalAlpha = 1; // short enough to stay on the terrace below
      g.fillStyle = P.cliff[i];
      g.beginPath();
      for (const [x, y, R, h] of rings) {
        ring(x, y, R);
        ring(x, y + h, R);
        g.rect(x - R, y, R * 2, h);
      }
      g.fill();
      g.strokeStyle = P.crag;
      if (near) {
        g.lineWidth = 1.8;
        g.beginPath();
        for (const [x, y, a, b] of by(q.cracks, 20)) {
          g.moveTo(x, y);
          g.lineTo(x + a, y + b);
        }
        g.stroke();
      }
      g.lineWidth = 2.4;
      g.beginPath();
      for (const [x, y, R] of rings) ring(x, y, R);
      g.stroke();
      g.fillStyle = P.hill[i];
      g.fill();
    });
    if (near) {
      g.strokeStyle = P.tuft;
      g.lineWidth = 1.8;
      g.beginPath();
      for (const [u, v] of by(tufts, 10)) {
        g.moveTo(u - 4, v - 3);
        g.lineTo(u - 1, v + 2);
        g.moveTo(u, v - 5);
        g.lineTo(u, v + 2);
        g.moveTo(u + 4, v - 3);
        g.lineTo(u + 1, v + 2);
      }
      g.stroke();
    }
  }
  const woods = round(s.woods);
  if (woods.length) {
    const firs = by(treesOf(s.woods).all, 26);
    const all = (part: keyof typeof FIR_PARTS, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (const [u, v, k] of firs) {
        FIR_PARTS[part].forEach(([a, b], i) =>
          i ? g.lineTo(u + a * k, v + b * k) : g.moveTo(u + a * k, v + b * k),
        );
        g.closePath();
      }
      g.fill();
    };
    g.strokeStyle = P.copse;
    g.lineWidth = 2.4;
    g.beginPath();
    for (const [x, y, r] of woods) ring(x, y, r);
    g.stroke();
    g.fillStyle = P.wood;
    g.fill();
    if (near) {
      g.globalAlpha = P.shade;
      all('shade', '#000');
      g.globalAlpha = 1;
      all('trunk', P.bark);
    }
    all('lit', P.tree[0]);
    all('dim', P.tree[1]);
  }
}
