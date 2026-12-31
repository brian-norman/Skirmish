// Something about to be built, and why it cannot be.
import { RULES } from '../../sim.ts';
import { TAU } from '../maths.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawContents } from '../pieces/crates.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';

/** Something about to be built, and with walls in hand the ends that they could join. */
export function drawGhost(stage: Stage) {
  const { g, view, palette: P, colourOf: C, isOnScreen: on } = stage;
  const { z } = view.cam;
  const G = view.ghost;
  if (G && G.k !== 'wall' && G.x !== undefined) {
    const R: { r: number; aura?: number; attackRadius?: number } = RULES[G.k];
    const c = G.why ? P.no : C(view.me!);
    if (G.k === 'strike') {
      g.globalAlpha = 0.22;
      g.fillStyle = c;
      g.beginPath();
      g.arc(G.x, G.y, R.r, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = c;
      g.lineWidth = 4;
      g.stroke();
      drawContents(g, 'aim', G.x, G.y, 26, c);
    } else {
      g.globalAlpha = 0.14;
      g.fillStyle = c;
      g.beginPath();
      g.arc(G.x, G.y, R.aura || R.attackRadius!, 0, TAU);
      g.fill();
      g.globalAlpha = G.why ? 0.45 : 0.9;
      drawPiece(g, G.k, G.x, G.y, G.why ? P.none : c, P);
      g.globalAlpha = 1;
    }
  }
  if (G && G.k === 'wall' && G.plan) {
    for (const w of G.plan) {
      g.globalAlpha = w.why ? 0.5 : 0.85;
      g.strokeStyle = w.why ? P.no : C(view.me!);
      g.lineWidth = w.why ? 3 : 8;
      g.beginPath();
      g.moveTo(w.x1, w.y1);
      g.lineTo(w.x2, w.y2);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  // With walls in hand: a dot on every loose end, and a ring where the line joins
  if (view.ends) {
    for (const [x, y] of view.ends) {
      if (on(x, y, 10)) {
        g.beginPath();
        g.arc(x, y, Math.max(6, 5 / z), 0, TAU);
        g.fillStyle = P.land;
        g.fill();
        g.strokeStyle = C(view.me!);
        g.lineWidth = Math.max(2.5, 2 / z);
        g.stroke();
      }
    }
  }
  if (G && G.k === 'wall') {
    for (const [x, y] of G.joins || []) {
      g.beginPath();
      g.arc(x, y, Math.max(13, 11 / z), 0, TAU);
      g.strokeStyle = P.ink;
      g.lineWidth = Math.max(3, 2.5 / z);
      g.stroke();
    }
  }
}

/** Why it cannot be built there, in words over the finger. */
export function drawGhostRefusal(stage: Stage) {
  const { g, palette: P, view } = stage;
  const { W } = view;
  const G = view.ghost;
  if (G && G.why && G.sx !== undefined) drawLabel(g, G.why, G.sx, G.sy - 48, P.no, '#fff', W);
}
