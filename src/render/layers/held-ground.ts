// Ground that somebody holds or is taking: round a last stand, in a mission, and round a building.
import { RULES } from '../../sim.ts';
import { TAU } from '../maths.ts';
import type { Stage } from '../stage.ts';

/** A last stand: the ground where its troops roll an extra die. */
export function drawLastStands(stage: Stage) {
  const { g, s, view, colourOf: C } = stage;
  const { now } = view;
  for (const p of s.players) {
    if (p.stand) {
      for (const b of s.structs) {
        if (b.k === 'base' && b.o === p.id) {
          const R = RULES.stand.aura;
          const k = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now * 4);
          g.globalAlpha = 0.12;
          g.fillStyle = C(p.id);
          g.beginPath();
          g.arc(b.x, b.y, R, 0, TAU);
          g.fill();
          g.globalAlpha = 0.45 + 0.4 * k;
          g.strokeStyle = C(p.id);
          g.lineWidth = 5;
          g.setLineDash([22, 14]);
          g.lineDashOffset = view.calm ? 0 : -now * 14;
          g.beginPath();
          g.arc(b.x, b.y, R, 0, TAU);
          g.stroke();
          g.setLineDash([]);
          g.lineDashOffset = 0;
          g.globalAlpha = 1;
        }
      }
    }
  }
}

/** A mission's ground to hold: the arc shows how far along whoever stands there is. */
export function drawMissionZone(stage: Stage) {
  const { g, s, palette: P, colourOf: C } = stage;
  const Z = s.mission?.zone;
  if (Z) {
    const c = Z.who! >= 0 ? C(Z.who!) : P.ink;
    g.globalAlpha = 0.12;
    g.fillStyle = c;
    g.beginPath();
    g.arc(Z.x, Z.y, Z.r, 0, TAU);
    g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = c;
    g.lineWidth = 3;
    g.setLineDash([3, 9]);
    g.stroke();
    g.setLineDash([]);
    if (Z.k! > 0 && Z.who! >= 0) {
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(Z.x, Z.y, Z.r, -TAU / 4, -TAU / 4 + TAU * Math.min(1, Z.k!));
      g.stroke();
      g.lineCap = 'round';
    }
    g.globalAlpha = 1;
  }
}

/** Takeover dial: fills clockwise from twelve in the attacker's colour. */
export function drawTakeovers(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const b of s.structs) {
    if (b.capBy >= 0) {
      const R = RULES[b.k].r + 19;
      const c = C(b.capBy);
      g.setLineDash([3, 9]);
      g.lineWidth = 2;
      g.strokeStyle = c;
      g.globalAlpha = 0.6;
      g.beginPath();
      g.arc(b.x, b.y, RULES[b.k].attackRadius, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.28;
      g.fillStyle = c;
      g.beginPath();
      g.arc(b.x, b.y, R, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.arc(b.x, b.y, R, -TAU / 4, -TAU / 4 + TAU * b.cap);
      g.closePath();
      g.fill();
    }
  }
}
