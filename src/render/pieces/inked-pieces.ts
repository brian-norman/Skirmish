// The paths of all pieces, ready for a canvas. They are made while this file loads, so Node cannot load it, nor whatever imports it.
import type { PiecePaths } from '../types.ts';
import { PIECES } from './piece-looks.ts';

/** The paths of each piece in `PIECES`. */
export const PIECE_PATHS: Record<string, PiecePaths> = Object.fromEntries(
  Object.entries(PIECES).map(([name, look]) => [
    name,
    {
      body: new Path2D(look.body),
      gap: new Path2D(look.gap || ''),
      line: new Path2D(look.line || ''),
    },
  ]),
);
