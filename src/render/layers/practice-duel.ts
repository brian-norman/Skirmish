// The slow duel of the practice map.
import * as Lesson from '../../tutorial.ts';
import { TAU } from '../maths.ts';
import { LINES } from '../palette.ts';
import { drawDie } from '../pieces/dice.ts';
import type { Stage } from '../stage.ts';

/** The tutorial's slow fight: two troops, with dice big enough to read. */
export function drawPracticeDuel(stage: Stage) {
  const { g, s, view, palette: P, screenX: sx, screenY: sy } = stage;
  const { now } = view;
  if (view.duel) {
    const d = view.duel;
    const R = Lesson.ROLL;
    const since = d.t - Lesson.WAIT;
    const met = d.t >= Lesson.MEET;
    const far = view.calm ? 0 : Math.max(0, 1 - d.t / Lesson.MEET) * 44;
    const shown = since >= R;
    const X = sx(d.x) + (d.up ? (d.up[d.n] ? -58 : 58) : 0);
    const Y = sy(d.y);
    const best = d.rounds[d.n].map((r) => Math.max(...r));
    const win = best[0] > best[1] ? 0 : 1;
    d.rounds[d.n].forEach((dice, i) => {
      const L = LINES[s.players[i ? 1 - view.me! : view.me!].color];
      const x = X + (i ? 58 + far : -58 - far);
      const out = shown && i !== win;
      const hop =
        shown && i === win && !view.calm
          ? Math.max(0, Math.sin(Math.min(1, (since - R) * 2.5) * Math.PI)) * 12
          : 0;
      g.globalAlpha = out ? Math.max(0.12, 1 - (since - R) * 1.4) : 1;
      g.fillStyle = L.c;
      g.strokeStyle = P.ink;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x, Y + 34 - hop, 15, 0, TAU);
      g.fill();
      g.stroke();
      if (met) {
        dice.forEach((n, j) => {
          const lost = shown && (i !== win || n !== best[i]);
          const pip =
            since < 0 ? 0 : shown ? n : view.calm ? 0 : 1 + ((Math.floor(now * 13) * 5 + i * 3 + j * 2) % 6);
          const w = dice.length > 1 ? 3 : 3.6;
          g.save();
          g.globalAlpha = lost ? 0.35 : 1;
          g.translate(x + (j - (dice.length - 1) / 2) * 50, Y - 30 - hop);
          g.scale(w, w);
          if (since >= 0 && !shown && !view.calm) g.rotate(Math.sin(now * 22 + i * 2 + j) * 0.22);
          if (pip) drawDie(g, 0, 0, pip, L.c, L.on);
          else {
            g.fillStyle = L.c;
            g.beginPath();
            g.roundRect(-7, -7, 14, 14, 3.4);
            g.fill();
            g.fillStyle = L.on;
            g.font = '800 10px Overpass, system-ui, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('?', 0, 0.6);
          }
          g.restore();
        });
      }
    });
    g.globalAlpha = 1;
  }
}
