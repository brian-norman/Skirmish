// The Mason's habits as a foe: walls go up piece by piece, and other people's buildings are left empty.
import * as Sim from '../../sim.ts';
import type { MissionWar, Segment, State } from '../../sim/types.ts';
import { hyp } from '../geometry.ts';
import { home } from '../holdings.ts';
import { FOE } from '../seats.ts';
import { tell } from '../speech.ts';

// One piece of wall a second, while the ground is theirs
export function raise(s: State, segs: Segment[]) {
  if (s.n % 30) return;
  const p = s.players[FOE];
  const had = p.inv.wall;
  for (const w of segs) {
    p.inv.wall = 1;
    if (Sim.placeWall(s, FOE, w)) break;
  }
  p.inv.wall = had;
}

// The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home.
export function leave(s: MissionWar) {
  const M = s.mission;
  M.own ||= s.structs.filter((b) => b.o === FOE).map((b) => b.id);
  for (const e of [...s.ev]) {
    if (e.k === 'take' && e.o === FOE && !M.own.includes(e.id)) {
      const b = s.structs.find((q) => q.id === e.id);
      if (b) {
        b.o = Sim.NOBODY;
        b.spawn = 0;
      }
      if (home(s)) {
        Sim.order(
          s,
          FOE,
          s.troops.filter((t) => t.o === FOE && hyp(t.x - e.x, t.y - e.y) < 130).map((t) => t.id),
          home(s)!.x,
          home(s)!.y + 60,
        );
      }
      tell(s, 'shoddy', 'mason', 'Shoddy work. Leave it.');
    }
  }
}
