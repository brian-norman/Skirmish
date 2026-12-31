// Crates and wagons: on the ground with their rings, on their way down, and how long a siege crate still takes.
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import { TAU } from '../maths.ts';
import { GOLD } from '../palette.ts';
import { drawPiece } from '../pieces/piece.ts';
import { drawCrate, drawContents } from '../pieces/crates.ts';
import { drawLabel } from '../pieces/label.ts';
import { PIECES } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';
import type { PieceName } from '../types.ts';

/** Supply drops on the ground: a ring to hold, with a dial like any other takeover. */
export function drawSupplyDrops(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, lookOf: look, farScale: far } = stage;
  const { now } = view;
  for (const d of s.drops || []) {
    const huge = d.k === 'siege';
    const R = Sim.ringOf(d);
    const landed = s.t >= d.at;
    const c = d.capBy >= 0 && !d.mixed ? C(d.capBy) : d.own! >= 0 ? C(d.own!) : P.ink;
    g.globalAlpha = landed ? 0.1 : 0.05;
    g.fillStyle = c;
    g.beginPath();
    g.arc(d.x, d.y, R, 0, TAU);
    g.fill();
    g.globalAlpha = landed ? 0.75 : 0.4;
    g.strokeStyle = c;
    g.lineWidth = huge ? 5 : 3;
    g.setLineDash([3, 9]);
    g.beginPath();
    g.arc(d.x, d.y, R, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    if (huge && !landed) {
      g.globalAlpha = 0.9;
      g.strokeStyle = GOLD;
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(d.x, d.y, R, -TAU / 4, -TAU / 4 + TAU * Math.max(0, 1 - (d.at - s.t) / RULES.final.fall));
      g.stroke();
      g.lineCap = 'round';
      if (d.at - s.t > RULES.supply.fall) drawContents(g, d.k, d.x, d.y, 26, P.ink);
    }
    if (d.k === 'wagon' && d.cap >= 1 && d.capBy >= 0) {
      // where it is going, for whoever wants to be there first
      g.globalAlpha = 0.6;
      g.strokeStyle = c;
      g.lineWidth = 6;
      g.setLineDash([1, 15]);
      g.lineDashOffset = view.calm ? 0 : -now * 16;
      g.beginPath();
      g.moveTo(d.x, d.y);
      for (const p of d.wp || []) g.lineTo(p[0], p[1]);
      g.lineTo(d.tx!, d.ty!); // it is under way
      g.stroke();
      g.setLineDash([]);
      g.lineDashOffset = 0;
    } else if (d.cap > 0) {
      g.globalAlpha = d.mixed ? 0.3 : 0.85;
      g.strokeStyle = C(d.capBy);
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(d.x, d.y, R, -TAU / 4, -TAU / 4 + TAU * Math.min(1, d.cap));
      g.stroke();
      g.lineCap = 'round';
    }
    g.globalAlpha = 1;
    const as = look(d);
    const at = PIECES[as as PieceName]?.label; // or undefined, for a kind of crate
    if (landed && as === d.k) drawCrate(g, d, d.x, d.y, P, 0);
    else if (landed) {
      const size = PIECES[as as PieceName].size! * far; // the campaign's own have a size
      drawPiece(g, as as PieceName, d.x, d.y, C(d.own ?? d.capBy), P, far);
      if (at) drawContents(g, d.k, d.x + at[0] * size, d.y + at[1] * size, at[2] * size, P.ink);
    }
  }
}

/** Crates under their parachutes, swaying a little. */
export function drawFallingCrates(stage: Stage) {
  const { g, s, view, palette: P } = stage;
  const { now } = view;
  for (const d of s.drops || []) {
    if (s.t < d.at && d.at - s.t < RULES.supply.fall) {
      const u = (d.at - s.t) / RULES.supply.fall;
      drawCrate(g, d, d.x + (view.calm ? 0 : Math.sin(now * 1.7) * 12 * u), d.y - 230 * u, P, 1);
    }
  }
}

/** How long until a siege crate lands. */
export function drawSiegeCountdowns(stage: Stage) {
  const { g, s, view, palette: P, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  for (const d of s.drops || []) {
    if (d.k === 'siege' && s.t < d.at) {
      const x = sx(d.x);
      const y = sy(d.y + Sim.ringOf(d)) + 22;
      if (x > -40 && x < W + 40 && y > 0 && y < H) {
        drawLabel(g, `Siege crate ${Math.ceil(d.at - s.t)}`, x, y, P.ink, P.land, 0);
      }
    }
  }
}
