// What the coach, the practice map or a mission points at.
import { TAU } from '../maths.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';

/** The rings and lines that point at something. */
export function drawMarks(stage: Stage) {
  const { g, view, palette: P, colourOf: C } = stage;
  const { now } = view;
  for (const m of view.marks || []) {
    if (m.r || m.line) {
      const u = view.calm ? 0.4 : (now * 0.8) % 1;
      if (m.line) {
        g.globalAlpha = 0.45;
        g.strokeStyle = C(view.me!);
        g.lineWidth = 7;
        g.setLineDash([1, 14]);
        g.beginPath();
        g.moveTo(...m.line[0]);
        g.lineTo(...m.line[1]);
        g.stroke();
        g.setLineDash([]);
      } else {
        g.strokeStyle = P.ink;
        g.lineWidth = 4;
        g.globalAlpha = 0.9 - u * 0.9;
        g.beginPath();
        g.arc(m.at[0], m.at[1], m.r + u * 22, 0, TAU);
        g.stroke();
        g.globalAlpha = 0.6;
        g.lineWidth = 3;
        g.setLineDash([2, 10]);
        g.beginPath();
        g.arc(m.at[0], m.at[1], m.r, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      g.globalAlpha = 1;
    }
  }
}

/** The words above them, and the names on roofs. */
export function drawMarkNames(stage: Stage) {
  const { g, view, palette: P, farScale: far, screenX: sx, screenY: sy } = stage;
  const { W } = view;
  const { z } = view.cam;
  for (const m of view.marks || []) {
    if (m.tag) {
      if (!m.roof) drawLabel(g, m.tag, sx(m.at[0]), sy(m.at[1] - m.r!) - 34, P.ink, P.land, W);
      else if (sx(m.at[0]) > 0 && sx(m.at[0]) < W) {
        const k = Math.max(0.68, Math.min(1, z / 0.4));
        g.save();
        g.translate(sx(m.at[0]), sy(m.at[1] - m.roof * far) - 18 * k);
        g.scale(k, k);
        drawLabel(g, m.tag, 0, 0, P.ink, P.land, 0);
        g.restore();
      } // a name, right on the roof, and only where the place itself is in sight
    }
  }
}
