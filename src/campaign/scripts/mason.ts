// The Mason's habits as a foe: walls go up piece by piece, and other people's buildings are left empty.
import * as Sim from '../../sim.ts';
import type { MissionWar, Segment, State } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { FOE } from '../seats.ts';
import { speakOnce } from '../speech.ts';

/**
 * Puts up one of these pieces of wall a second, the first that has room. It costs the foe nothing. The mission calls it while the ground is
 * theirs.
 */
export function raiseWall(s: State, segs: Segment[]) {
  if (s.n % 30) return;
  const p = s.players[FOE];
  const had = p.inv.wall;
  for (const w of segs) {
    p.inv.wall = 1;
    if (Sim.placeWall(s, FOE, w)) break;
  }
  p.inv.wall = had;
}

/** The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home. */
export function leaveTakenBuildings(s: MissionWar) {
  const M = s.mission;
  M.own ||= s.structs.filter((b) => b.o === FOE).map((b) => b.id);
  for (const e of [...s.ev]) {
    if (e.k === 'take' && e.o === FOE && !M.own.includes(e.id)) {
      const b = s.structs.find((q) => q.id === e.id);
      if (b) {
        b.o = Sim.NOBODY;
        b.spawn = 0;
      }
      if (baseOf(s)) {
        Sim.order(
          s,
          FOE,
          s.troops.filter((t) => t.o === FOE && lengthOf(t.x - e.x, t.y - e.y) < 130).map((t) => t.id),
          baseOf(s)!.x,
          baseOf(s)!.y + 60,
        );
      }
      speakOnce(s, 'shoddy', 'mason', 'Shoddy work. Leave it.');
    }
  }
}
