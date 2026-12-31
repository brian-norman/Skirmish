// What a piece of the ground holds. Most pieces are nothing but land, or nothing but what lies round it, and are painted with far less work.
import type { SeenWar } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { Outline } from '../../sim/types.ts';
import type { Box, Palette } from '../types.ts';

/** `land`: only land. `beyond`: only sea, or what lies beyond the edge of the map. `mixed`: anything else. */
export type GroundKind = 'land' | 'beyond' | 'mixed';

/** How far a shore, a river or the edge of the map is seen, with its shallows, bank and shadow, in map units. */
const SHORE_REACHES = 50;

/** What there is in a box of the map with its middle at (x, y). */
export function kindOfGround(s: SeenWar, box: Box, x: number, y: number): GroundKind {
  const hasCoast = s.coast.length > 0;
  const isDry = !hasShoreIn(s, box);
  const isDeep = Sim.deep(s, x, y);
  const isBeyond = hasCoast
    ? isDry && isDeep && !s.lakes.some((lake) => Sim.inside(lake, x, y))
    : isOffMap(s, box);
  if (isBeyond) return 'beyond';
  const isAtEdge = !hasCoast && isAtEdgeOfMap(s, box);
  return isDry && !isAtEdge && !isDeep ? 'land' : 'mixed';
}

/** The colour of what lies round the land: the sea or, on a map without a coast, nothing. */
export const colourBeyond = (s: SeenWar, palette: Palette) => (s.coast.length ? palette.water : palette.off);

/** Is a coast, a river or the shore of a lake to be seen in this box? */
const hasShoreIn = (s: SeenWar, box: Box) =>
  isOutlineNear(s.coast, box, SHORE_REACHES, true) ||
  isOutlineNear(s.river, box, SHORE_REACHES + RULES.river.width, false) ||
  s.lakes.some((lake) => isOutlineNear(lake, box, SHORE_REACHES, true));

/**
 * Has an outline a corner in this box, or up to `margin` beyond it? If it is a loop, the side from its last corner to the first counts as well, by the
 * box it fits in. The other sides do not.
 */
export const isOutlineNear = (
  outline: Outline,
  [x0, y0, x1, y1]: Box,
  margin: number,
  isLoop: boolean,
): boolean =>
  outline.some((corner, i) => {
    const from = i === 0 && isLoop ? outline[outline.length - 1] : corner;
    return (
      Math.max(from[0], corner[0]) > x0 - margin &&
      Math.min(from[0], corner[0]) < x1 + margin &&
      Math.max(from[1], corner[1]) > y0 - margin &&
      Math.min(from[1], corner[1]) < y1 + margin
    );
  });

/** Does this box lie outside the map, too far off to see its edge? */
const isOffMap = (s: SeenWar, [x0, y0, x1, y1]: Box) =>
  x0 > s.w + SHORE_REACHES || y0 > s.h + SHORE_REACHES || x1 < -SHORE_REACHES || y1 < -SHORE_REACHES;

/** Does this box lie across the edge of the map, or near it? */
const isAtEdgeOfMap = (s: SeenWar, [x0, y0, x1, y1]: Box) =>
  x0 < SHORE_REACHES || y0 < SHORE_REACHES || x1 > s.w - SHORE_REACHES || y1 > s.h - SHORE_REACHES;
