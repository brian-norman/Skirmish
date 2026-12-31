// Draws a war on a canvas. Reads the state, never changes it. This is all that the rest of the game, the tests and the tools see of the drawing.
//
// Where things are, in render/. Each file uses only what stands above it or in its own folder, and none go round in a circle:
//   types.ts            what the drawing is given, and what it is made of
//   maths.ts, palette.ts    small sums, and colours
//   motion.ts, effect-list.ts    little movements that are only for show, and what fades on the map: when each began
//   pieces/             drawing one piece, crate, die or label, wherever it goes. Their looks are in piece-looks.ts
//   ground/             the ground, and the light and the night over it:
//     tile-size.ts, scratch.ts    the tiles, and the canvases that are kept to work on
//     landforms.ts, countryside.ts, land.ts    hills, forests and the country round them
//     outlines.ts, water.ts, bridge.ts    shores, water and what crosses it
//     painter.ts        all of that together, for one piece of the ground
//     sky.ts, lights.ts, castle-reach.ts, darkness.ts    the hour, what gives light, and night over a tile
//     tiles.ts          keeping the tiles, and putting them on the screen
//   stage.ts            what all layers of a frame share
//   layers/             everything on top of the ground, a file for each kind of thing
//   frame.ts            one frame: the ground, the light, and the layers in their order
//
// Node can load every file here that does not import one of the two below: all that only works things out, and most that only draws on a canvas it
// is given.

// These two make canvases and paths while they load, which only a page can. Nothing else does anything before it is called. They come first, in this
// order, so that it does not depend on who imports what below.
import './render/pieces/inked-pieces.ts';
import './render/ground/scratch.ts';

export type * from './render/types.ts';
export { clear, draw } from './render/frame.ts';
export { hop } from './render/motion.ts';
export { LINES } from './render/palette.ts';
export { contents } from './render/pieces/crates.ts';
export { icon } from './render/pieces/piece-looks.ts';
