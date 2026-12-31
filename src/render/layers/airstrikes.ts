// Airstrikes on their way in.
import { RULES } from '../../sim.ts';
import { TAU } from '../maths.ts';
import type { Stage } from '../stage.ts';

/** Airstrikes on their way in, for everyone to see. */
export function drawAirstrikes(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const m of s.bombs || []) {
    const u = Math.max(0, (m.at - s.t) / RULES.strike.delay);
    const R = RULES.strike.r;
    const c = C(m.o);
    g.globalAlpha = 0.16;
    g.fillStyle = c;
    g.beginPath();
    g.arc(m.x, m.y, R, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = c;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(m.x, m.y, R, 0, TAU);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(m.x, m.y, 8 + (R + 60) * u, 0, TAU);
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      g.moveTo(m.x + i * 12, m.y + j * 12);
      g.lineTo(m.x + i * 26, m.y + j * 26);
    }
    g.stroke();
  }
}
