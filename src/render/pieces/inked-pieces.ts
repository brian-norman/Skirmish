// The paths of all pieces, ready for a canvas. They are made while this file loads, so Node cannot load it, nor whatever imports it.
import type { PiecePaths } from '../types.ts';
import { PIECES } from './piece-looks.ts';

/** The paths of each piece in `PIECES`. */
export const PIECE_PATHS: Record<string, PiecePaths> = Object.fromEntries(
  Object.entries(PIECES).map(([k, p]) => [
    k,
    { body: new Path2D(p.body), gap: new Path2D(p.gap || ''), line: new Path2D(p.line || '') },
  ]),
);
