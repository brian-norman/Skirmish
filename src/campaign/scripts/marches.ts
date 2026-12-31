// Ways to send troops out: a march that keeps hours, a column that never looks round, and a quick grab.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, State, Troop, TroopId } from '../../sim/types.ts';
import { hyp } from '../geometry.ts';
import { home } from '../holdings.ts';
import { crowd } from '../maps/settlements.ts';
import { own } from '../notes.ts';
import { FOE } from '../seats.ts';
import { DAY, hour } from '../time.ts';
import type { March, RaidOptions } from '../types.ts';

// A march that keeps hours: gather at `at`, set off at `go`. `where` says how many, where to and where to meet, or nothing today.
export function raid(
  s: MissionWar,
  where: () => March | false | undefined,
  { o = FOE, at = 9, go = 12, M = own(s, o) }: RaidOptions = {},
) {
  // M: where it keeps its notes, for a second march a day
  const h = hour(s);
  if (h >= at && h < go && M.muster !== s.day) {
    M.muster = s.day;
    const w = where();
    M.band = [];
    if (!w) return;
    const h0 = home(s, o);
    if (!h0) return;
    const idle = s.troops
      .filter(
        (t) =>
          t.o === o &&
          !t.moving &&
          hyp(t.x - w.x, t.y - w.y) > 170 &&
          !(w.keep || []).some(([x, y, r]) => hyp(t.x - x, t.y - y) < r),
      )
      .sort((a, b) => hyp(a.x - h0.x, a.y - h0.y) - hyp(b.x - h0.x, b.y - h0.y) || a.id - b.id);
    M.band = idle
      .slice(0, Math.max(0, Math.min(Math.round(w.n), idle.length - (w.home || 6))))
      .map((t) => t.id); // someone always stays at home
    if (M.band.length) {
      Sim.order(s, o, M.band, ...w.meet);
      M.off = [w.x, w.y, w.x2 ?? w.x, w.y2 ?? w.y];
    }
  }
  if (h >= go && M.band?.length && M.muster === s.day) {
    const [x, y, x2, y2] = M.off!;
    const half = x2 === x && y2 === y ? M.band.length : Math.ceil(M.band.length * 0.6);
    Sim.order(s, o, M.band.slice(0, half), x, y);
    Sim.order(s, o, M.band.slice(half), x2, y2);
    M.band = [];
  }
}

// The Major never counts and never looks round: a fresh column forms up, and two hours later goes straight at its goal.
// `list` has the times in days. Returns the ids that have just set off.
export function column(
  s: MissionWar,
  list: number[],
  form: (i: number) => [n: number, x: number, y: number],
): TroopId[] | null {
  const M = s.mission;
  const i = M.sent || 0;
  if (i >= list.length) return null;
  const left = list[i] - s.t / DAY;
  if (!M.band?.length && left < 2 / 24) {
    const [n, x, y] = form(i);
    const from = s.next;
    crowd(s, FOE, n, x, y);
    M.band = s.troops.filter((t) => t.id >= from && t.o === FOE).map((t) => t.id);
  }
  if (left > 0 || !M.band) return null;
  const ids = M.band;
  M.band = [];
  M.sent = i + 1;
  return ids;
}

// A quick grab: whoever is free and nearest home goes straight for a spot, leaving `keep` behind
export function pounce(s: State, o: PlayerId, n: number, x: number, y: number, keep = 6) {
  const h = home(s, o);
  if (!h) return;
  const far = (t: Troop) => hyp(t.x - h.x, t.y - h.y);
  const idle = s.troops
    .filter((t) => t.o === o && !t.moving)
    .sort((a, b) => far(a) - far(b) || a.id - b.id)
    .slice(keep);
  Sim.order(
    s,
    o,
    idle.slice(0, Math.round(n)).map((t) => t.id),
    x,
    y,
  );
}
