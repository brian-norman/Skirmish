// Painting a bridge.
import { RULES } from '../../sim.ts';
import type { Bridge } from '../../sim/types.ts';
import type { Palette } from '../types.ts';

/** How much darker than others the shadow of a bridge is, which stands above the water. */
const SHADOW_DARKER = 1.6;
/** Where the shadow falls, and how much shorter than the bridge it is at each end, in map units. */
const SHADOW_X = 6;
const SHADOW_Y = 14;
const SHADOW_SHORTER = 8;

/** How far below the deck the beams are drawn, the nearer one first, in map units. */
const BEAM_DROPS = [3, 7];

/** Map units from the middle of one plank to the next, and how wide the gap between two is. */
const PLANK = 9;
const PLANK_GAP = 1.8;

const RAIL_WIDTH = 4;
const POST_SIZE = 8;

/** Planks on beams, a little above the water. */
export function paintBridge(g: CanvasRenderingContext2D, [x, y, ux, uy]: Bridge, palette: Palette) {
  const { half, wide } = RULES.bridge;
  /** Paints with (0, 0) in the middle of the bridge, moved by (dx, dy), and its length along the first axis. */
  const alongBridge = (dx: number, dy: number, paint: () => void) => {
    g.save();
    g.transform(ux, uy, -uy, ux, x + dx, y + dy);
    paint();
    g.restore();
  };
  g.globalAlpha = palette.shade * SHADOW_DARKER;
  g.fillStyle = '#000';
  alongBridge(SHADOW_X, SHADOW_Y, () =>
    g.fillRect(SHADOW_SHORTER - half, -wide, half * 2 - SHADOW_SHORTER * 2, wide * 2),
  );
  g.globalAlpha = 1;
  g.fillStyle = palette.beam;
  for (const drop of BEAM_DROPS) {
    alongBridge(0, drop, () => g.fillRect(-half, -wide, half * 2, wide * 2));
  }
  alongBridge(0, 0, () => {
    paintDeck(g, palette, half, wide);
    paintRails(g, palette, half, wide);
  });
}

/** The planks, and the gaps between them. */
function paintDeck(g: CanvasRenderingContext2D, palette: Palette, half: number, wide: number) {
  g.fillStyle = palette.deck;
  g.fillRect(-half, -wide, half * 2, wide * 2);
  g.lineCap = 'butt';
  g.strokeStyle = palette.beam;
  g.lineWidth = PLANK_GAP;
  g.beginPath();
  for (let x = -half + PLANK; x < half - 2; x += PLANK) {
    g.moveTo(x, -wide);
    g.lineTo(x, wide);
  }
  g.stroke();
}

/** A rail along each side, with square posts: a dot would be a troop. */
function paintRails(g: CanvasRenderingContext2D, palette: Palette, half: number, wide: number) {
  g.strokeStyle = palette.ink;
  g.fillStyle = palette.ink;
  g.lineWidth = RAIL_WIDTH;
  g.lineCap = 'round';
  g.beginPath();
  for (const side of [-wide, wide]) {
    g.moveTo(-half, side);
    g.lineTo(half, side);
  }
  g.stroke();
  for (const side of [-wide, wide]) {
    for (const x of [-half, 0, half]) {
      g.fillRect(x - POST_SIZE / 2, side - POST_SIZE / 2, POST_SIZE, POST_SIZE);
    }
  }
}
