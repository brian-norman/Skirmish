// Airstrikes landing.
import { cacheOf } from '../cache.ts';
import { rollDie } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { State } from '../types.ts';
import { keepRubble } from '../walls.ts';

/** Lets every airstrike land that is due: troops in its ring roll for their lives, and walls take the blow. */
export function landAirstrikes(s: State) {
  const R = RULES.strike;
  let hit = false;
  for (const m of s.bombs) {
    if (s.t >= m.at) {
      m.gone = hit = true;
      emit(s, 'boom', { x: m.x, y: m.y, o: m.o });
      for (const t of s.troops) {
        if (lengthOf(t.x - m.x, t.y - m.y) < R.r && rollDie(s) <= R.dies) {
          t.dead = true;
          s.players[t.o].lost++;
          if (!ally(s, t.o, m.o)) s.players[m.o].kills++;
          emit(s, 'die', { x: t.x, y: t.y, o: t.o });
        }
      }
      for (const w of s.walls) {
        if (segDist(m.x, m.y, w.x1, w.y1, w.x2, w.y2) < R.r) {
          const up = w.hp > 0;
          w.hp -= R.wall;
          if (up && w.hp <= 0) {
            keepRubble(s, w);
            emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
          }
        }
      }
    }
  }
  if (hit) {
    s.bombs = s.bombs.filter((m) => !m.gone);
    s.troops = s.troops.filter((t) => !t.dead);
    s.walls = s.walls.filter((w) => w.hp > 0);
    cacheOf(s).walls = null;
  }
}
