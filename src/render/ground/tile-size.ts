// How big the tiles of the ground are, which the painting, the light and the canvases for them have to agree on.

// The ground does not change, so it is painted in square tiles, a few milliseconds' worth to a frame, which move about with the camera. Under them lies the
// whole map in one small picture (`wide`), so there is always something to see before a tile is ready. While zooming the tiles are stretched, and `wide` shows
// what lies round them. New ones are painted when the camera comes to rest, or on the way in when the old ones are too coarse; those (`last`) are shown until the new
// ones cover the screen. No spot is drawn twice in a frame if it can be helped: on a big screen that is most of the work.
export const TILE_SIZE = 256;
// A tile as it looks in the middle of the night: at dusk and dawn it is laid over the plain one, more or less of it. The darkness is a pixel wider all round, or the tiles would not meet.
export const GLOOM_CELL = 8;
