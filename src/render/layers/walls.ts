// Walls, and what is left of them.
import { RULES } from '../../sim.ts';
import { overshoot } from '../maths.ts';
import { ageOf, rattles } from '../motion.ts';
import type { Stage } from '../stage.ts';

/** Rubble: walls that will stand again at dawn unless somebody is in the way. */
export function drawRubble(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const p of s.players) {
    if (p.rubble?.length) {
      g.beginPath();
      for (const [x1, y1, x2, y2] of p.rubble) {
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
      }
      g.globalAlpha = 0.55;
      g.strokeStyle = C(p.id);
      g.lineWidth = 5;
      g.setLineDash([1, 9]);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
  }
}

/** The edge in your colour round teammates' walls, which go on top of it. */
export function drawMateWalls(stage: Stage) {
  const { g, s, view, colourOf: C, isMate: mate } = stage;
  if (s.teams) {
    g.beginPath();
    for (const w of s.walls) {
      if (mate(w.o)) {
        g.moveTo(w.x1, w.y1);
        g.lineTo(w.x2, w.y2);
      }
    }
    g.strokeStyle = C(view.me!);
    g.lineWidth = 14;
    g.stroke();
  }
}

/** Walls: pale track, solid part shrinks with health. */
export function drawWalls(stage: Stage) {
  const { g, s, view, colourOf: C, isOnScreen: on } = stage;
  const { now } = view;
  for (const pass of [0, 1]) {
    for (const w of s.walls) {
      const u = view.calm ? 1 : Math.min(1, ageOf(w, now) / 0.25);
      if (!on(w.x1, w.y1, 60)) continue;
      const sh = rattles.has(w.id) ? Math.sin(now * 90 + w.id) * 1.8 : 0;
      const k =
        (pass ? Math.max(0.06, w.hp / RULES.wall.hp) : 1) * (u < 1 ? Math.max(0.05, overshoot(u)) : 1);
      if (!pass && w.hp >= RULES.wall.hp) continue;
      const mx = (w.x1 + w.x2) / 2 + sh;
      const my = (w.y1 + w.y2) / 2 - sh;
      const dx = ((w.x2 - w.x1) / 2) * k;
      const dy = ((w.y2 - w.y1) / 2) * k;
      g.globalAlpha = pass ? 1 : 0.28;
      g.strokeStyle = C(w.o);
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(mx - dx, my - dy);
      g.lineTo(mx + dx, my + dy);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}
