// The ground within reach of a castle.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import { TAU } from '../maths.ts';
import { ownerColour } from '../palette.ts';
import type { Box, Frame, Palette } from '../types.ts';
import { traceShore } from './outlines.ts';

/** Whether a castle's reach goes as far as the shore, for each castle that has been drawn. */
const reachesShore = new WeakMap<object, boolean>();

/** The reach of every castle in a box of the map, on land only. Cutting it off at the shore is slow, so only where it gets there. */
export function drawCastleReach(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  view: Frame,
  P: Palette,
  [x0, y0, x1, y1]: Box = [-1e9, -1e9, 1e9, 1e9],
) {
  const R = RULES.castle.aura;
  for (const b of s.structs) {
    if (b.k === 'castle' && b.x + R > x0 && b.x - R < x1 && b.y + R > y0 && b.y - R < y1) {
      let cut = reachesShore.get(b);
      if (cut === undefined) {
        const d = R + 30;
        reachesShore.set(
          b,
          (cut = s.coast.length
            ? Sim.shoreDist(s, b.x, b.y) < d
            : b.x < d || b.y < d || b.x > s.w - d || b.y > s.h - d),
        );
      }
      if (cut) {
        g.save();
        g.beginPath();
        s.coast.length ? traceShore(g, s.coast) : g.roundRect(0, 0, s.w, s.h, 46);
        g.clip();
      }
      g.beginPath();
      g.arc(b.x, b.y, R, 0, TAU);
      g.globalAlpha = view.night ? 0.16 : 0.1;
      g.fillStyle = ownerColour(s, b.o, P);
      g.fill();
      g.globalAlpha = 1;
      if (cut) g.restore();
    }
  }
}
