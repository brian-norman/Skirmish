// Signs at the edge of the screen for what goes on beyond it.
import { TAU } from '../maths.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawContents } from '../pieces/crates.ts';
import { PIECES } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';

/** Supply drops off screen: a small picture at the edge, with an arrow that way. */
export function drawCrateDirections(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  if (view.me !== null) {
    for (const d of s.drops || []) {
      if (d.own! >= 0 && !d.band?.length) continue; // a hoard is for finding
      const x = sx(d.x);
      const y = sy(d.y);
      if (x > -20 && x < W + 20 && y > -20 && y < H + 20) continue;
      const ex = Math.max(34, Math.min(W - 34, x));
      const ey = Math.max(150, Math.min(H - 160, y));
      const a = Math.atan2(y - ey, x - ex);
      g.fillStyle = P.ink;
      g.beginPath();
      g.arc(ex, ey, 20, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(ex + Math.cos(a) * 29, ey + Math.sin(a) * 29);
      g.lineTo(ex + Math.cos(a + 0.6) * 19, ey + Math.sin(a + 0.6) * 19);
      g.lineTo(ex + Math.cos(a - 0.6) * 19, ey + Math.sin(a - 0.6) * 19);
      g.fill();
      drawContents(g, d.k, ex, ey, 11, P.land);
      if (d.capBy >= 0) {
        g.strokeStyle = C(d.capBy);
        g.lineWidth = 5;
        g.beginPath();
        g.arc(ex, ey, 20, -TAU / 4, -TAU / 4 + TAU * Math.min(1, d.cap));
        g.stroke();
      }
    }
  }
}

/** Your buildings, and teammates' bases, under attack off screen: each at the edge, with its dial. */
export function drawAttackWarnings(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, lookOf: look, isMate: mate, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  if (view.me !== null) {
    for (const b of s.structs) {
      if ((b.o === view.me || (b.k === 'base' && mate(b.o))) && b.capBy >= 0) {
        const x = sx(b.x);
        const y = sy(b.y);
        if (x > 0 && x < W && y > 0 && y < H) continue;
        const ex = Math.max(34, Math.min(W - 34, x));
        const ey = Math.max(120, Math.min(H - 130, y));
        const c = C(b.capBy);
        g.fillStyle = P.paper;
        g.beginPath();
        g.arc(ex, ey, 21, 0, TAU);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(ex, ey);
        g.arc(ex, ey, 21, -TAU / 4, -TAU / 4 + TAU * b.cap);
        g.fill();
        drawPiece(g, look(b), ex, ey, C(b.o), P, 0.42 / (PIECES[look(b)].size || 1));
      }
    }
  }
}
