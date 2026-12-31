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
  colourOf: (o: PlayerId) => string;
  /** What a building or crate looks like: a piece of the campaign's, or its own kind. */
  lookOf: { (b: Seen<Struct>): Costume | StructKind; (b: Seen<Drop>): Costume | DropKind };
  /** How many times bigger the campaign's own places are, on a map seen from far off. */
  farScale: number;
  /** The same for one piece: 1 for all that are not the campaign's. */
  pieceScale: (k: PieceName) => number;
  /** How far the screen reaches from its middle, in map units, however much it shakes. */
  halfWidth: number;
  halfHeight: number;
  /** Is it on the screen, if it reaches `d` far? */
  isOnScreen: (x: number, y: number, d: number) => boolean;
  /** Is it a teammate's, and not the player's own? */
  isMate: (o: PlayerId) => boolean;
  /** Where on the screen a place of the map is. */
  screenX: (x: number) => number;
  screenY: (y: number) => number;
}

/**
 * Works out what the layers of this frame share. The shaking of the frame has to be settled by then, as more of the map can come into sight with it.
 */
export function setStage(g: CanvasRenderingContext2D, s: SeenWar, view: Frame, P: Palette): Stage {
  const { cam, W, H } = view;
  const { z } = cam;
  const C = (o: PlayerId) => ownerColour(s, o, P);
  // What it looks like. A crate that looks like any other keeps its own kind, which is not in PIECES. A mission's `look` names a piece, or nothing.
  const look = <Kind extends string>(b: (Seen<Struct> | Seen<Drop>) & { readonly k: Kind }) =>
    (Campaign.isMissionWar(s) && Campaign.look(s, b)) || b.k;
  const far = Math.max(1, Math.min(1.8, 0.42 / z));
  const big = (k: PieceName) => (PIECES[k].size ? far : 1); // on a map seen from far off, the campaign's own places stand out
  const mx = (W / 2 + motion.shake) / z;
  const my = (H / 2 + motion.shake) / z;
  const on = (x: number, y: number, d: number) =>
    Math.abs(x - cam.x) < mx + d && Math.abs(y - cam.y) < my + d; // is it on the screen, if it reaches d far?
  const mate = (o: PlayerId) => view.me !== null && o >= 0 && o !== view.me && Sim.ally(s, o, view.me); // teammates' things are edged in your colour
  const sx = (x: number) => (x - cam.x) * z + W / 2;
  const sy = (y: number) => (y - cam.y) * z + H / 2;
  return {
    g,
    s,
    view,
    palette: P,
    colourOf: C,
    lookOf: look,
    farScale: far,
    pieceScale: big,
    halfWidth: mx,
    halfHeight: my,
    isOnScreen: on,
    isMate: mate,
    screenX: sx,
    screenY: sy,
  };
}
