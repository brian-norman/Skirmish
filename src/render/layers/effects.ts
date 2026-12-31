// What fades on the map: dice, explosions, rings and bits that fly off. effect-list.ts keeps them.
import { RULES } from '../../sim.ts';
import { effects } from '../effect-list.ts';
import { TAU } from '../maths.ts';
import { GOLD, LINES } from '../palette.ts';
import { CRATE_NAMES } from '../pieces/crates.ts';
import { drawDie } from '../pieces/dice.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';

/** Every effect that is not over yet. Takes those that are over off the list. */
export function drawEffects(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, isOnScreen: on } = stage;
  const { now } = view;
  const { z } = view.cam;
  let dice = 0;
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    const u = (now - e.t) / e.d;
    if (u >= 1 || u < 0) {
      effects.splice(i, 1);
      continue;
    }
    if ((e.k === 'duel' || e.k === 'die' || e.k === 'hit' || e.k === 'turn') && !on(e.x, e.y, 50)) continue;
    if (e.k === 'duel') {
      if (z < 0.6 || ++dice > 26) continue;
      g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      const y = e.y - 25 - (view.calm ? 0 : Math.sin(Math.min(1, u * 2.4) * Math.PI) * 4);
      const A = LINES[s.players[e.a[0]].color];
      const B = LINES[s.players[e.b[0]].color];
      for (const [n, side, L] of [
        [e.a[2], -1, A],
        [e.b[2], 1, B],
      ] as const) {
        for (let i = Math.min(2, n || 0); i > 0; i--) {
          g.fillStyle = L.c;
          g.strokeStyle = P.land;
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(e.x + side * (8 + i * 4) - 7, y - i * 5 - 7, 14, 14, 3.4);
          g.fill();
          g.stroke();
        }
      } // the extra dice, stacked behind
      const fade = g.globalAlpha;
      const win = view.calm ? 0 : Math.max(0, Math.sin(Math.min(1, u * 2.2) * Math.PI)) * 0.3; // the winning die jumps, the losing one dims, and one that wins a tie for two reasons has a golden edge
      (
        [
          [e.a, -8, A],
          [e.b, 8, B],
        ] as const
      ).forEach(([d, dx, L], i) => {
        const k = e.w === i ? 1 + win : 1;
        g.globalAlpha = e.w >= 0 && e.w !== i ? fade * 0.55 : fade;
        g.save();
        g.translate(e.x + dx, y);
        g.scale(k, k);
        if (e.trump && e.w === i) {
          g.fillStyle = GOLD;
          g.strokeStyle = P.ink;
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(-10.5, -10.5, 21, 21, 6);
          g.fill();
          g.stroke();
        }
        drawDie(g, 0, 0, d[1], L.c, L.on);
        g.restore();
      });
      g.globalAlpha = fade;
    } else if (e.k === 'die') {
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 3 * (1 - u) + 0.5;
      g.beginPath();
      g.arc(e.x, e.y, 6 + u * 11, 0, TAU);
      g.stroke();
    } else if (e.k === 'hit') {
      g.globalAlpha = 0.5 * (1 - u);
      g.strokeStyle = P.ink;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(e.x, e.y, 9, 0, TAU);
      g.stroke();
    } else if (e.k === 'bit') {
      const q = 1 - (1 - u) * (1 - u);
      g.globalAlpha = 1 - u;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x + e.vx * q * 0.7, e.y + e.vy * q * 0.7, e.r * (1 - u * 0.6), 0, TAU);
      g.fill();
    } else if (e.k === 'turn') {
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, 26 - 18 * u, 0, TAU);
      g.stroke();
    } else if (e.k === 'boom') {
      const R = RULES.strike.r;
      const q = 1 - (1 - u) ** 3;
      g.globalAlpha = (1 - u) * 0.75;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x, e.y, R * (0.4 + 0.75 * q), 0, TAU);
      g.fill();
      g.globalAlpha = 1 - u;
      g.strokeStyle = P.ink;
      g.lineWidth = 12 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, R * (0.5 + 1.3 * q), 0, TAU);
      g.stroke();
    } else if (e.k === 'open') {
      g.globalAlpha = Math.max(0, 1 - u * 2.2);
      g.strokeStyle = C(e.o);
      g.lineWidth = 10 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 20 + u * 200, 0, TAU);
      g.stroke();
      g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1;
      const K = LINES[s.players[e.o].color];
      const h = view.calm ? 0 : 26 * (1 - (1 - u) ** 2);
      g.save();
      g.translate(e.x, e.y - 24 - h);
      g.scale(1 / Math.min(1, z), 1 / Math.min(1, z));
      drawLabel(g, CRATE_NAMES[e.kind], 0, 0, K.c, K.on, 0);
      g.restore();
    } else if (e.k === 'out') {
      const q = 1 - (1 - u) ** 2;
      for (const i of [0, 1]) {
        g.globalAlpha = (1 - u) * (i ? 0.9 : 0.16);
        g.beginPath();
        g.arc(e.x, e.y, 30 + q * 760, 0, TAU);
        if (i) {
          g.strokeStyle = C(e.o);
          g.lineWidth = 26 * (1 - u);
          g.stroke();
        } else {
          g.fillStyle = C(e.o);
          g.fill();
        }
      }
    } else if (e.k === 'stand') {
      const q = 1 - (1 - u) ** 2;
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 16 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 30 + q * (RULES.stand.aura - 30), 0, TAU);
      g.stroke();
    } else if (e.k === 'take' && e.b === 'base') {
      const q = 1 - (1 - u) ** 2;
      g.globalAlpha = (1 - u) * 0.3;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x, e.y, 30 + q * 260, 0, TAU);
      g.fill();
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 14 * (1 - u);
      g.stroke();
    } else {
      g.globalAlpha = (1 - u) * 0.8;
      g.strokeStyle = C(e.o);
      g.lineWidth = 6 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 20 + u * (e.k === 'take' ? 120 : 34), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}
