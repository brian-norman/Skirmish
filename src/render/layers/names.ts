// People's names on the map, online.
import { RULES } from '../../sim.ts';
import type { PlayerId, TroopId } from '../../sim/types.ts';
import { LINES } from '../palette.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { ShownTroop } from '../types.ts';

/**
 * Online, people's names in their colours: on their bases, or on their troops when no base of theirs is in sight. Computers have none. `sides`: the
 * troops that `drawTroops` drew, by player.
 */
export function drawNames(stage: Stage, sides: ShownTroop[][]) {
  const { g, s, view, isOnScreen: on, screenX: sx, screenY: sy } = stage;
  const { W } = view;
  const { z } = view.cam;
  if (view.names) {
    for (const p of s.players) {
      const name = view.names[p.id];
      if (!name || p.id === view.me || !p.alive) continue;
      const homes = s.structs.filter((b) => b.k === 'base' && b.o === p.id && on(b.x, b.y, 0));
      const k = W <= 640 ? 0.66 : Math.max(0.72, Math.min(1, z / 0.7));
      const at = (x: number, y: number) => {
        g.save();
        g.translate(x, y);
        g.scale(k, k);
        drawLabel(g, name, 0, 0, LINES[p.color].c, LINES[p.color].on, 0);
        g.restore();
      };
      for (const b of homes) at(sx(b.x), sy(b.y + RULES.base.r + 8) + 16 * k);
      const q = homes.length
        ? null
        : nameBearerOf(
            p.id,
            sides[p.id].filter((q) => on(q.x, q.y, 0)),
          );
      if (q) at(sx(q.x), sy(q.y - 12) - 16 * k);
    }
  }
}

/** Which of a rival's troops carries their name. */
export const nameBearers = new Map<PlayerId, TroopId>();

/**
 * That troop, out of those in sight: one with many others round it, and the same one for as long as it is in sight, so that the name does not jump
 * about.
 */
function nameBearerOf(o: PlayerId, list: ShownTroop[]): ShownTroop | null {
  const old = list.find((q) => q.t.id === nameBearers.get(o));
  if (old) return old;
  let best: ShownTroop | null = null;
  let most = -1;
  for (let i = 0, step = Math.ceil(list.length / 24); i < list.length; i += step) {
    const a = list[i];
    let n = 0;
    for (const b of list) if (Math.abs(a.x - b.x) < 60 && Math.abs(a.y - b.y) < 60) n++;
    if (n > most) {
      most = n;
      best = a;
    }
  }
  if (best) nameBearers.set(o, best.t.id);
  else nameBearers.delete(o);
  return best;
}
