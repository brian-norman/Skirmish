// The ground within reach of a castle.
import type { Seen, SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Struct } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import { ownerColour } from '../palette.ts';
import type { Box, Frame, Palette } from '../types.ts';
import { traceEdgeOfLand } from './outlines.ts';

/** The shore is cut out this much before the reach gets there, in map units. */
const SHORE_MARGIN = 30;

/** How strong the colour of its owner is on the ground: a share, in dark colours and in light ones. */
const REACH_ALPHA_DARK = 0.16;
const REACH_ALPHA_LIGHT = 0.1;

/** Larger than any map. */
const EVERYWHERE: Box = [-1e9, -1e9, 1e9, 1e9];

/** Whether a castle's reach goes as far as the shore, for each castle that has been drawn. */
const reachesShore = new WeakMap<object, boolean>();

/** Whether the reach of this castle goes as far as the shore or, on a map without a coast, the edge of the map. Worked out once for each. */
function isNearShore(s: SeenWar, castle: Seen<Struct>): boolean {
  const known = reachesShore.get(castle);
  if (known !== undefined) return known;
  const { x, y } = castle;
  const reach = RULES.castle.aura + SHORE_MARGIN;
  const isNear = s.coast.length
    ? Sim.shoreDist(s, x, y) < reach
    : x < reach || y < reach || x > s.w - reach || y > s.h - reach;
  reachesShore.set(castle, isNear);
  return isNear;
}

/** The reach of every castle in a box of the map, on land only. Cutting it off at the shore is slow, so only where it gets there. */
export function drawCastleReach(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  view: Frame,
  palette: Palette,
  [x0, y0, x1, y1]: Box = EVERYWHERE,
) {
  const radius = RULES.castle.aura;
  for (const struct of s.structs) {
    if (struct.k !== 'castle') continue;
    const { x, y } = struct;
    if (x + radius <= x0 || x - radius >= x1 || y + radius <= y0 || y - radius >= y1) continue;
    const isCutOff = isNearShore(s, struct);
    if (isCutOff) {
      g.save();
      g.beginPath();
      traceEdgeOfLand(g, s);
      g.clip();
    }
    g.beginPath();
    g.arc(x, y, radius, 0, TAU);
    g.globalAlpha = view.night ? REACH_ALPHA_DARK : REACH_ALPHA_LIGHT;
    g.fillStyle = ownerColour(s, struct.o, palette);
    g.fill();
    g.globalAlpha = 1;
    if (isCutOff) g.restore();
  }
}
