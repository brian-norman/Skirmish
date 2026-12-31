// Troops.
import * as Sim from '../../sim.ts';
import { overshoot, TAU } from '../maths.ts';
import { ageOf, lunges, motion } from '../motion.ts';
import { GOLD } from '../palette.ts';
import type { Stage } from '../stage.ts';
import type { ShownTroop } from '../types.ts';

/**
 * Troops, by colour. The pip shows which way they face. Each is a circle of its own: many in one path are far slower to fill. Rivals in a forest are
 * left out until one of ours is close. Someone watching, or already beaten, sees everything. Returns those that were drawn, by player.
 */
export function drawTroops(stage: Stage): ShownTroop[][] {
  const { g, s, view, palette: P, colourOf: C, isOnScreen: on, isMate: mate } = stage;
  const { now } = view;
  const { z } = view.cam;
  const spy = view.me !== null && s.over === null && s.players[view.me].alive;
  const L = view.lerp;
  const sides = s.players.map((): ShownTroop[] => []);
  const troops: ShownTroop[] = [];
  for (const t of s.troops) {
    let x = t.px + (t.x - t.px) * L;
    let y = t.py + (t.y - t.py) * L;
    if (!on(x, y, 30)) {
      ageOf(t, now);
      continue;
    }
    if (spy && Sim.hidden(s, t, view.me)) continue;
    const l = lunges.size && lunges.get(t.id);
    if (l) {
      const u = (now - l[0]) / 0.26;
      const push = u < 0.35 ? (6 * u) / 0.35 : (6 * (1 - u)) / 0.65;
      x += push * l[1];
      y += push * l[2];
    }
    let r = 1;
    if (!view.calm) {
      const a = ageOf(t, now);
      const h = now - (motion.hopAt.get(t) ?? -9);
      r =
        (a < 0.28 ? Math.max(0.05, overshoot(a / 0.28)) : 1) *
        (h > 0 && h < 0.24 ? 1 + 0.38 * Math.sin((h / 0.24) * Math.PI) : 1);
    }
    const q = { t, x, y, r };
    troops.push(q);
    sides[t.o].push(q);
  }
  const discs = (list: ShownTroop[], r: number, c: string) => {
    g.fillStyle = c;
    for (const q of list) {
      g.beginPath();
      g.arc(q.x, q.y, r * q.r, 0, TAU);
      g.fill();
    }
  };
  if (view.sel.size) {
    discs(
      troops.filter((q) => view.sel.has(q.t.id)),
      9,
      P.ink,
    );
  }
  for (const p of s.players) {
    if (Sim.sieging(s, p.id)) {
      // siege power: a golden edge, for everyone to see
      const R = 10.5 + (view.calm ? 0 : Math.sin(now * 5) * 0.9);
      if (z > 0.45) discs(sides[p.id], R + 1.2, P.ink);
      discs(sides[p.id], R, GOLD);
    }
  }
  if (s.teams) {
    discs(
      troops.filter((q) => mate(q.t.o)),
      9,
      C(view.me!),
    );
  }
  if (z > 0.45) {
    for (const p of s.players) {
      // speed lines on anyone ready to charge
      let any = false;
      g.beginPath();
      for (const { t, x, y } of sides[p.id]) {
        if ((t.x !== t.px || t.y !== t.py) && Sim.charging(s, t)) {
          any = true;
          const c = Math.cos(t.a);
          const q = Math.sin(t.a);
          g.moveTo(x - c * 8, y - q * 8);
          g.lineTo(x - c * 17, y - q * 17);
        }
      }
      if (any) {
        g.strokeStyle = C(p.id);
        g.lineWidth = 3;
        g.globalAlpha = 0.6;
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }
  for (const p of s.players) discs(sides[p.id], 6.4, C(p.id));
  if (z > 0.55) {
    g.fillStyle = '#fff';
    for (const { t, x, y } of troops) {
      g.beginPath();
      g.arc(x + Math.cos(t.a) * 2.9, y + Math.sin(t.a) * 2.9, 1.9, 0, TAU);
      g.fill();
    }
  }
  return sides;
}
