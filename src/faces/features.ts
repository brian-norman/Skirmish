// What several of the characters have in their faces: eyes, brows, mouths, and the nose that runs in a family.
import type { Mood } from '../campaign/state.ts';
import { dot, PAPER, path } from './drawing.ts';
import type { Side } from './drawing.ts';

/** The skin of the twins, the Mason and the Beekeeper, and the outline of their nose. */
export const TWINS_SKIN = '#b5764f';
export const TWINS_NOSE = 'M-7 3Q-8 11 -13 17Q-12 26 0 25Q12 26 13 17Q8 11 7 3';

/** Two lashes at the outer end of a lid that has come down by `lowered`. */
function lashes(side: Side, x: number, y: number, lowered: number, length: number): string {
  const outer = `l${side * length} ${-length * 0.9}`;
  const inner = `M${side * (x + 8)} ${y - 6 + lowered / 2}l${side * length * 0.7} ${-length}`;
  return outer + inner;
}

/**
 * An eye of the twins: bright, with a coloured iris under one bold lid. It is `x` from the middle of the face. `lowered` is how far the lid has
 * come down, and `lash` how long the lashes are, 0 for none.
 */
export function twinEye(side: Side, x: number, y: number, iris: string, lowered: number, lash = 0): string {
  const innerCorner = `${side * (x - 14)} ${y + 2}`;
  const outerCorner = `${side * (x + 15)} ${y - 1}`;
  const white = `M${innerCorner}Q${side * x} ${y - 14 + lowered} ${outerCorner}Q${side * (x + 1)} ${y + 12} ${innerCorner}Z`;
  const lid = `M${innerCorner}Q${side * x} ${y - 15 + lowered} ${outerCorner}`;
  return [
    path(white, PAPER, 0),
    dot(side * x, y - 0.5, 7, iris),
    dot(side * x, y - 0.5, 3.6),
    dot(side * x + 2.5, y - 3.5, 2.1, PAPER),
    path(lid + (lash ? lashes(side, x, y, lowered, lash) : ''), 'none', 5.5),
  ].join('');
}

/** The colours of a `brightEye`: the iris, the light in it, and the fold above the lid. */
interface EyeColours {
  iris: string;
  light: string;
  fold: string;
}
/** A bigger and brighter eye, for the Magpie and the Duchess. `lowered` is how far the lid comes down in a smile. */
export function brightEye(side: Side, lowered: number, { iris, light, fold }: EyeColours): string {
  const white = `M${side * 8} 3Q${side * 13} -12 ${side * 25} -12Q${side * 35} -11 ${side * 41} -4Q${side * 33} 9 ${side * 22} 9Q${side * 13} 9 ${side * 8} 3Z`;
  const lid = `M${side * 8} ${3 + lowered / 2}Q${side * 13} ${-12 + lowered} ${side * 25} ${-12 + lowered}Q${side * 35} ${-11 + lowered} ${side * 41} -4`;
  const twoLashes = `L${side * 49} -11M${side * 35} ${-9 + lowered}L${side * 42} -17`;
  return [
    path(white, PAPER, 0),
    dot(side * 24, -2, 8.6, iris),
    dot(side * 24, 1, 5.2, light),
    dot(side * 24, -2, 4.2),
    dot(side * 24 + 3.2, -5.5, 2.6, PAPER),
    path(lid + twoLashes, 'none', 5),
    path(`M${side * 15} -17Q${side * 25} -21 ${side * 35} -16`, 'none', 2.5, fold),
  ].join('');
}

/** An eyebrow of the twins, `x` from the middle of the face: straight and slanting when cross, otherwise a bow, and a higher one when glad. */
export function twinBrow(side: Side, x: number, y: number, mood: Mood, width: number, colour: string) {
  if (mood === 'cross') {
    return path(`M${side * (x - 15)} ${y + 7}L${side * (x + 16)} ${y - 5}`, 'none', width, colour);
  }
  const rise = mood === 'glad' ? 15 : 10;
  const bow = `M${side * (x - 15)} ${y}Q${side * (x + 2)} ${y - rise} ${side * (x + 17)} ${y + 1}`;
  return path(bow, 'none', width, colour);
}

/** A mouth of the twins, `reach` to either side: a grin full of teeth when glad, and otherwise a line over a lower lip in the colour `lip`. */
export function twinMouth(y: number, reach: number, mood: Mood, lip: string): string {
  if (mood === 'glad') {
    const grin = `M${-reach} ${y - 4}Q0 ${y + 3} ${reach} ${y - 4}Q${reach * 0.7} ${y + 15} 0 ${y + 15}Q${-reach * 0.7} ${y + 15} ${-reach} ${y - 4}Z`;
    return path(grin, PAPER, 5.5);
  }
  const line =
    mood === 'cross'
      ? `M${1 - reach} ${y + 5}Q0 ${y - 5} ${reach - 1} ${y + 5}`
      : `M${1 - reach} ${y - 1}Q0 ${y + 8} ${reach} ${y - 4}`;
  const lowerLip = `M-7 ${y + 11}Q0 ${y + 14} 7 ${y + 11}`;
  return path(line, 'none', 6) + path(lowerLip, 'none', 4.5, lip);
}
