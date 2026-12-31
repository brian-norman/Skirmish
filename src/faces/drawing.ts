// The inks and strokes that every portrait is made of, as pieces of SVG.
//
// Outlines are written as SVG writes them: M goes somewhere, L draws a line there, H and V one that is level or upright, Q a curve that bends towards
// the first point on its way to the second, and Z back to where it began. Small letters count from where the pen is. The middle of the face is
// 0, 0, x grows to the right and y downwards. For example 'M-10 40Q0 50 10 40' is a smile 20 wide, a little below the nose.
import type { Mood } from '../campaign/state.ts';

/** Which half of a face something is on: -1 for the left and 1 for the right, as seen. Whatever is at `side * x` is the same on both. */
export type Side = -1 | 1;
/** A portrait. */
export interface Head {
  /** The square that is shown at small sizes: its left and top edge, and its width. */
  near: [left: number, top: number, width: number];
  /** The picture as pieces of SVG, the furthest back first. `own` is the colour of whatever is theirs, such as a hat. */
  draw(own: string, mood: Mood): string[];
}

/** The three colours that everybody has in their portrait: the lines, whatever is white, and whatever is gold. */
export const INK = '#1d1d1b';
export const PAPER = '#ffffff';
export const GOLD = '#f5b50a';
/** The thick line round everything. */
const OUTLINE = 9;

/** An outline, or an open line. Without a `width` it has no line round it. */
export const path = (outline: string, fill = 'none', width = OUTLINE, line = INK) =>
  `<path d="${outline}" fill="${fill}" stroke="${width ? line : 'none'}" stroke-width="${width}"/>`;

/** A disc. Without a `width` it has no line round it. */
export const dot = (x: number, y: number, radius: number, fill = INK, width = 0) =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${width ? INK : 'none'}" stroke-width="${width}"/>`;

/** An empty ring. */
export const ring = (x: number, y: number, radius: number, width: number, dashes = '') =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="none" stroke="${INK}" stroke-width="${width}"${dashes && ` stroke-dasharray="${dashes}"`}/>`;

/** A soft patch of colour on a cheek. */
export const blush = (x: number, y: number, width: number, height: number, fill: string, opacity: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${width}" ry="${height}" fill="${fill}" opacity="${opacity}"/>`;

/** Something drawn round 0, 0, put at (x, y) and turned by so many degrees. */
export const placed = (x: number, y: number, degrees: number, ...pieces: string[]) =>
  `<g transform="translate(${x} ${y}) rotate(${degrees})">${pieces.join('')}</g>`;

/** What is on both sides of a face, first the left and then the right. */
export const both = (draw: (side: Side) => string) => draw(-1) + draw(1);
