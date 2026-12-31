// What the player's hand does to the map: gathering troops, tapping, and the last order.
import type { Point } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';

/** Your last order: a streak from the troops to the spot, and a mark that stays until they get there. */
export function drawLastOrder(stage: Stage) {
  const { g, view, colourOf: C } = stage;
  const { now } = view;
  const T = view.trail;
  const O = view.goal;
  if (O) {
    g.globalAlpha = 0.75;
    g.strokeStyle = C(view.me!);
    g.lineWidth = 3;
    g.setLineDash([5, 7]);
    g.lineDashOffset = view.calm ? 0 : -now * 16;
    g.beginPath();
    g.arc(O.x, O.y, O.r, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    g.globalAlpha = 1;
  }
  if (T && now - T.t < 0.5 && !view.calm) {
    const u = (now - T.t) / 0.5;
    const a = 1 - (1 - Math.min(1, u * 1.6)) ** 3;
    const b = Math.max(0, u * 1.5 - 0.5);
    const at = (k: number): Point => [T.x0 + (T.x - T.x0) * k, T.y0 + (T.y - T.y0) * k];
    g.globalAlpha = 0.55 * (1 - u);
    g.strokeStyle = C(view.me!);
    g.lineWidth = 10 * (1 - u) + 2;
    g.beginPath();
    g.moveTo(...at(b));
    g.lineTo(...at(a));
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** A ring that closes round each place just tapped. */
export function drawPings(stage: Stage) {
  const { g, view, palette: P } = stage;
  const { now } = view;
  const { z } = view.cam;
  for (const p of view.pings) {
    const u = (now - p.t) / 0.7;
    if (u >= 1) continue;
    g.globalAlpha = 1 - u;
    g.strokeStyle = P.ink;
    g.lineWidth = 3 / z;
    g.beginPath();
    g.arc(p.x, p.y, (24 - 18 * u) / z, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** Something under the finger from the first moment. */
export function drawTouch(stage: Stage) {
  const { g, view, colourOf: C } = stage;
  const { now } = view;
  const h = view.touch;
  if (h && !view.gather) {
    const u = Math.min(1, (now - h.t) / 0.17);
    g.globalAlpha = 0.35 * u;
    g.strokeStyle = C(view.me!);
    g.lineWidth = 4;
    g.beginPath();
    g.arc(h.x, h.y, 44 - 28 * u, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** The ring that a finger held down draws round troops, and how many it has. */
export function drawGatherRing(stage: Stage) {
  const { g, view, palette: P, colourOf: C } = stage;
  const { now } = view;
  const q = view.gather;
  if (q) {
    g.beginPath();
    g.arc(q.sx, q.sy, q.r, 0, TAU);
    g.globalAlpha = 0.13;
    g.fillStyle = C(view.me!);
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 3;
    g.strokeStyle = C(view.me!);
    g.stroke();
    const n = view.sel.size;
    const pop = view.calm ? 0 : Math.max(0, 1 - (now - (q.t || 0)) / 0.16) * 0.28;
    const ly = Math.max(26 + (view.top || 0), Math.min(q.sy - q.r - 20, q.sy - 74));
    g.save();
    g.translate(q.sx, ly);
    g.scale(1.25 + pop, 1.25 + pop);
    drawLabel(g, String(n), 0, 0, P.ink, P.land, 0);
    g.restore();
  }
}
