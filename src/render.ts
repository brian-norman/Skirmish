// Draws a war on a canvas. Reads the state, never changes it. This is all that the rest of the game, the tests and the tools see of the drawing.
//
// Where things are, in render/. Each file uses only what stands above it or in its own folder, and none go round in a circle:
//   types.ts            what the drawing is given, and what it is made of
//   palette.ts, maths.ts    colours, and small sums
//   motion.ts, effect-list.ts    little movements that are only for show, and what fades on the map: when each began
//   pieces/             drawing one piece, crate, die or label, wherever it goes
//   ground/             what never moves: painting the ground a tile at a time, and the light and the night over it. Its order is in its files:
//                       tile-size.ts, scratch.ts (the canvases kept to work on), what is painted, painter.ts, the light, and tiles.ts, which puts it on the screen
//   stage.ts            what all layers of a frame share
//   layers/             everything on the ground, a file for each kind of thing
//   frame.ts            one frame: the ground, the light, and the layers in their order

// These two make canvases and paths while they load, which only a page can. Nothing else does anything before it is called. They come first, in this order,
// so that it does not depend on who imports what below.
import './render/pieces/inked-pieces.ts';
import './render/ground/scratch.ts';

export type * from './render/types.ts';
export { clear, draw } from './render/frame.ts';
export { hop } from './render/motion.ts';
export { LINES } from './render/palette.ts';
export { contents } from './render/pieces/crates.ts';
export { icon } from './render/pieces/piece-looks.ts';
