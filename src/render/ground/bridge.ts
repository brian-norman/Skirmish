// Painting a bridge.
import { RULES } from '../../sim.ts';
import type { Bridge } from '../../sim/types.ts';
import type { Palette } from '../types.ts';

/** Planks on beams, a little above the water. */
export function paintBridge(g: CanvasRenderingContext2D, [x, y, ux, uy]: Bridge, P: Palette) {
  const { half: h, wide: w } = RULES.bridge;
  const put = (dx: number, dy: number, f: () => void) => {
    g.save();
    g.transform(ux, uy, -uy, ux, x + dx, y + dy);
    f();
    g.restore();
  };
  g.globalAlpha = P.shade * 1.6;
  g.fillStyle = '#000';
  put(6, 14, () => g.fillRect(8 - h, -w, h * 2 - 16, w * 2));
  g.globalAlpha = 1;
  g.fillStyle = P.beam;
  for (const d of [3, 7]) put(0, d, () => g.fillRect(-h, -w, h * 2, w * 2));
  put(0, 0, () => {
    g.fillStyle = P.deck;
    g.fillRect(-h, -w, h * 2, w * 2);
    g.lineCap = 'butt';
    g.strokeStyle = P.beam;
    g.lineWidth = 1.8;
    g.beginPath();
    for (let i = -h + 9; i < h - 2; i += 9) {
      g.moveTo(i, -w);
      g.lineTo(i, w);
    }
    g.stroke();
    g.strokeStyle = g.fillStyle = P.ink;
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    for (const q of [-w, w]) {
      g.moveTo(-h, q);
      g.lineTo(h, q);
    }
    g.stroke();
    for (const q of [-w, w]) for (const i of [-h, 0, h]) g.fillRect(i - 4, q - 4, 8, 8);
  }); // square posts: a dot would be a troop
}
