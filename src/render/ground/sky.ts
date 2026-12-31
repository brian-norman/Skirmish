// How dark the night is and how red the sky, by the hour.
import type { SeenWar } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Sky } from '../types.ts';

/** The light: how deep the night is and how red the sky, 0 to 1. It is dark from hour RULES.evening until the new day. */
export const skyOf = (s: SeenWar): Sky => {
  const F = RULES.evening;
  const h = ((s.t / RULES.daySeconds) % 1) * 24;
  const up = (a: number, b: number) => Math.max(0, Math.min(1, (h - a) / (b - a)));
  if (s.scripted && !s.mission) return { night: 0, red: 0, soon: false };
  const first = s.t < RULES.daySeconds;
  const night = h < 2 ? (first ? 0 : 0.55 * (1 - up(0, 2))) : h < 23 ? up(F - 2, F) : 1 - 0.45 * up(23, 24);
  return {
    night,
    soon: !night && h > F - 3,
    red: h < 4 ? (first ? 0 : 1 - up(0, 4)) : h < 23 ? up(F - 4, F - 1) * (1 - up(F - 1, F + 1)) : up(23, 24),
  };
};
