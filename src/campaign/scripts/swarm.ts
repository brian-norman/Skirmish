// How the Beekeeper's troops move: all at once by day, and not at all at night.
import * as Sim from '../../sim.ts';
import { ally, RULES } from '../../sim.ts';
import type { MissionWar, PlayerId, Point, State } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { notesOf } from '../notes.ts';
import { hourOf } from '../time.ts';

/** Are the bees awake? They sleep for as long as the map is dark. */
export const beesAwake = (s: State) => hourOf(s) < RULES.evening;

/**
 * The Beekeeper's troops come out by day, all at once, to whichever of `spots` needs them most, and go home to bed at night. `keep` of them
 * never leave.
 */
export function swarm(s: MissionWar, o: PlayerId, spots: Point[], keep: number) {
  if (s.n % 30) return;
  const M = notesOf(s, o);
  const hive = baseOf(s, o);
  if (!hive) return;
  const foes = (p: Point) =>
    s.troops.some((t) => !ally(s, t.o, o) && lengthOf(t.x - p[0], t.y - p[1]) < 200 && !Sim.hidden(s, t, o));
  const lost = (p: Point) => s.structs.some((b) => b.x === p[0] && b.y === p[1] && !ally(s, b.o, o));
  const to = beesAwake(s)
    ? spots
        .filter((p) => foes(p) || lost(p))
        .sort((a, b) => lengthOf(a[0] - hive.x, a[1] - hive.y) - lengthOf(b[0] - hive.x, b[1] - hive.y))[0]
    : null;
  const all = s.troops.filter((t) => t.o === o);
  const out = all.filter((t) => M.out?.includes(t.id));
  if (!to) {
    if (out.length) Sim.order(s, o, M.out!, hive.x, hive.y);
    M.out = [];
    M.to = null;
    return;
  }
  const more = all
    .filter((t) => !t.moving && !out.includes(t) && lengthOf(t.x - hive.x, t.y - hive.y) < 170)
    .sort((a, b) => a.id - b.id)
    .slice(keep);
  const ids = [...out, ...more].map((t) => t.id);
  if (M.to !== to.join() ? ids.length > 5 : more.length > 5) {
    Sim.order(s, o, M.to === to.join() ? more.map((t) => t.id) : ids, ...to);
    M.out = ids;
    M.to = to.join();
  }
}
