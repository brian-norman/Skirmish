// What all layers of one frame share.
import * as Campaign from '../campaign.ts';
import type { Costume } from '../campaign/types.ts';
import type { Seen, SeenWar } from '../seen.ts';
import * as Sim from '../sim.ts';
import type { Drop, DropKind, PlayerId, Struct, StructKind } from '../sim/types.ts';
import { motion } from './motion.ts';
import { ownerColour } from './palette.ts';
import { PIECES } from './pieces/piece-looks.ts';
import type { Frame, Palette, PieceName } from './types.ts';

/** Below this zoom the campaign's own places grow, so that they stand out, up to `MOST_GROWTH` times. */
const GROW_BELOW_ZOOM = 0.42;
const MOST_GROWTH = 1.8;

/** What every layer of a frame works with. `setStage` makes one for each frame. */
export interface Stage {
  g: CanvasRenderingContext2D;
  s: SeenWar;
  view: Frame;
  palette: Palette;
  /**
   * The colour of a player's things, or of what nobody owns. The layers ask for that of `view.me!`: only somebody who plays has troops in hand, orders,
   * walls or marks, and `me` is null for nobody who plays.
   */
  colourOf: (owner: PlayerId) => string;
  /** What a building or crate looks like: a piece of the campaign's, or its own kind. */
  lookOf: { (struct: Seen<Struct>): Costume | StructKind; (drop: Seen<Drop>): Costume | DropKind };
  /** How many times bigger the campaign's own places are, on a map seen from far off. */
  farScale: number;
  /** The same for one piece: 1 for all that are not the campaign's. */
  pieceScale: (name: PieceName) => number;
  /** How far the screen reaches from its middle, in map units, however much it shakes. */
  halfWidth: number;
  halfHeight: number;
  /** Is it on the screen, if it reaches `reach` far? */
  isOnScreen: (x: number, y: number, reach: number) => boolean;
  /** Is it a teammate's, and not the player's own? */
  isMate: (owner: PlayerId) => boolean;
  /** Where on the screen a place of the map is. */
  screenX: (x: number) => number;
  screenY: (y: number) => number;
}

/**
 * Works out what the layers of this frame share. The shaking of the frame has to be settled by then, as more of the map can come into sight with it.
 */
export function setStage(g: CanvasRenderingContext2D, s: SeenWar, view: Frame, palette: Palette): Stage {
  const { cam, W: width, H: height } = view;
  const { z: zoom } = cam;
  const farScale = Math.max(1, Math.min(MOST_GROWTH, GROW_BELOW_ZOOM / zoom));
  const halfWidth = (width / 2 + motion.shake) / zoom;
  const halfHeight = (height / 2 + motion.shake) / zoom;
  return {
    g,
    s,
    view,
    palette,
    colourOf: (owner) => ownerColour(s, owner, palette),
    // A crate that looks like any other keeps its own kind, which is not in PIECES. A mission's `look` names a piece, or nothing.
    lookOf: <Kind extends string>(thing: (Seen<Struct> | Seen<Drop>) & { readonly k: Kind }) =>
      (Campaign.isMissionWar(s) && Campaign.look(s, thing)) || thing.k,
    farScale,
    pieceScale: (name) => (PIECES[name].size ? farScale : 1),
    halfWidth,
    halfHeight,
    isOnScreen: (x, y, reach) =>
      Math.abs(x - cam.x) < halfWidth + reach && Math.abs(y - cam.y) < halfHeight + reach,
    isMate: (owner) => view.me !== null && owner >= 0 && owner !== view.me && Sim.ally(s, owner, view.me),
    screenX: (x) => (x - cam.x) * zoom + width / 2,
    screenY: (y) => (y - cam.y) * zoom + height / 2,
  };
}
